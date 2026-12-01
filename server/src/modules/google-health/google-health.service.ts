import { Types } from 'mongoose';
import { appConfig, isGoogleHealthConfigured } from '../../config/app.config';
import { GoogleConnection, GoogleConnectionDocument, SourceSyncResult } from '../../models/google-connection.model';
import { RawDayBucket } from '../../models/raw-day-bucket.model';
import { User } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { addDays, todayCalendarDay } from '../../utilities/calendar-date';
import { logger } from '../../utilities/logger';
import { isOAuthStateValid, signOAuthState, toCodeChallenge } from '../../utilities/oauth-state';
import { syncArchive } from './archive/raw-archive.service';
import { deriveDailyMetrics } from './daily-metrics.service';
import {
    buildAuthorizationUrl,
    exchangeAuthorizationCode,
    GoogleGrantRevokedError,
    refreshAccessToken,
    revokeToken
} from './google-oauth.client';

const OAUTH_STATE_PURPOSE = 'google-health-connect';
export const OAUTH_STATE_LIFETIME_MS = 10 * 60 * 1000;
const OAUTH_STATE_LIFETIME = OAUTH_STATE_LIFETIME_MS / 1000;
/** Refresh a bit before Google's expiry so a slow sync does not run into it. */
const TOKEN_REFRESH_MARGIN_MS = 2 * 60 * 1000;
/** Fitbit back-fills late syncs; re-reading a few days keeps the gap closed. */
const RESYNC_OVERLAP_DAYS = 3;
/** The first sync loads this much history; empty days cost nothing. */
const BACKFILL_DAYS = 730;
/**
 * Raise when the archive logic changes in a way that needs the history again.
 * 2: rollup ranges no longer exceed Google's limit across the DST change.
 */
const BACKFILL_VERSION = 2;
/**
 * Raise when a derived metric is added or computed differently; the next sync
 * re-derives the whole history from the archive without fetching it again.
 * 1: training load (Edwards TRIMP).
 */
const DERIVED_METRICS_VERSION = 1;
const MILLISECONDS_PER_SECOND = 1000;

export interface GoogleHealthStatus {
    isConfigured: boolean;
    isConnected: boolean;
    requiresReconnect: boolean;
    connectedAt: Date | null;
    isSyncing: boolean;
    isBackfilled: boolean;
    lastSyncAt: Date | null;
    lastSyncResults: SourceSyncResult[];
    archive: ArchiveSourceSummary[];
}

export interface ArchiveSourceSummary {
    source: string;
    days: number;
    points: number;
    firstDay: string;
    lastDay: string;
}

interface RunningSync {
    controller: AbortController;
    finished: Promise<void>;
}

/** Users with a sync running right now; a second trigger waits for the next round. */
const runningSyncs = new Map<string, RunningSync>();

/** Ends a running sync and waits until it has written its last byte. */
const stopSync = async (userId: string): Promise<void> => {
    const running = runningSyncs.get(userId);
    running?.controller.abort();
    await running?.finished;
};

const summarizeArchive = async (userId: string): Promise<ArchiveSourceSummary[]> =>
    RawDayBucket.aggregate<ArchiveSourceSummary>([
        { $match: { userId: new Types.ObjectId(userId) } },
        {
            $group: {
                _id: '$source',
                days: { $sum: 1 },
                points: { $sum: '$pointCount' },
                firstDay: { $min: '$day' },
                lastDay: { $max: '$day' }
            }
        },
        { $project: { _id: 0, source: '$_id', days: 1, points: 1, firstDay: 1, lastDay: 1 } },
        { $sort: { source: 1 } }
    ]);

export const getStatus = async (userId: string): Promise<GoogleHealthStatus> => {
    const connection = await GoogleConnection.findOne({ userId });
    return {
        isConfigured: isGoogleHealthConfigured(),
        isConnected: connection !== null,
        requiresReconnect: connection?.requiresReconnect ?? false,
        connectedAt: connection?.connectedAt ?? null,
        isSyncing: runningSyncs.has(userId),
        isBackfilled: (connection?.archiveBackfillVersion ?? 0) >= BACKFILL_VERSION,
        lastSyncAt: connection?.lastSyncAt ?? null,
        lastSyncResults: connection?.lastSyncResults ?? [],
        archive: connection ? await summarizeArchive(userId) : []
    };
};

/** `nonce` stays in a cookie of the browser that asks; only its hash goes into the state. */
export const createConnectUrl = (userId: string, nonce: string): string => {
    if (!isGoogleHealthConfigured()) {
        throw new AppError('googleHealth.notConfigured', 503);
    }
    return buildAuthorizationUrl(
        signOAuthState({ purpose: OAUTH_STATE_PURPOSE, nonce, subject: userId }, appConfig.jwtSecret, OAUTH_STATE_LIFETIME),
        toCodeChallenge(nonce)
    );
};

const expiresAt = (expiresInSeconds: number): Date => new Date(Date.now() + expiresInSeconds * MILLISECONDS_PER_SECOND);

/** A spent or expired code is the user's old link, not a server error. */
const redeemCode = async (code: string, nonce: string) => {
    try {
        return await exchangeAuthorizationCode(code, nonce);
    } catch (error) {
        if (error instanceof GoogleGrantRevokedError) {
            throw new AppError('googleHealth.invalidState', 400);
        }
        throw error;
    }
};

/**
 * Stores the grant for the signed-in user, and only if this very user asked for
 * it in this very browser. Otherwise a forwarded link would put one person's
 * health data into another person's account.
 */
export const completeConnection = async (userId: string, nonce: string | null, code: string, state: string): Promise<void> => {
    if (!nonce || !isOAuthStateValid(state, { purpose: OAUTH_STATE_PURPOSE, nonce, subject: userId }, appConfig.jwtSecret)) {
        throw new AppError('googleHealth.invalidState', 400);
    }
    const tokens = await redeemCode(code, nonce);
    const existing = await GoogleConnection.findOne({ userId });
    const refreshToken = tokens.refreshToken ?? existing?.refreshToken;
    if (!refreshToken) {
        throw new AppError('googleHealth.noRefreshToken', 400);
    }
    await GoogleConnection.findOneAndUpdate(
        { userId },
        {
            userId: new Types.ObjectId(userId),
            accessToken: tokens.accessToken,
            refreshToken,
            accessTokenExpiresAt: expiresAt(tokens.expiresInSeconds),
            grantedScopes: tokens.grantedScopes,
            connectedAt: new Date(),
            requiresReconnect: false
        },
        { upsert: true }
    );
    // The account may have been deleted meanwhile: an orphaned grant would keep syncing.
    if (!(await User.exists({ _id: userId }).read('primary'))) {
        await disconnect(userId);
        throw new AppError('error.sessionExpired', 401);
    }
};

/**
 * Ends the access for good. The connection goes first, so no new sync can start;
 * only then is the running one stopped, which would otherwise keep writing with
 * the token it holds in memory.
 */
export const disconnect = async (userId: string): Promise<void> => {
    let connection: GoogleConnectionDocument | null = null;
    try {
        connection = await GoogleConnection.findOneAndDelete({ userId });
    } finally {
        // Even if the database's answer got lost: the deletion may have gone through.
        await stopSync(userId);
    }
    if (connection) {
        await revokeToken(connection.refreshToken).catch((error: Error) =>
            logger.warn('Google token revoke failed', error.message)
        );
    }
};

const ensureFreshAccessToken = async (connection: GoogleConnectionDocument, signal: AbortSignal): Promise<string> => {
    if (connection.accessTokenExpiresAt.getTime() - TOKEN_REFRESH_MARGIN_MS > Date.now()) {
        return connection.accessToken;
    }
    try {
        const tokens = await refreshAccessToken(connection.refreshToken, signal);
        connection.accessToken = tokens.accessToken;
        connection.accessTokenExpiresAt = expiresAt(tokens.expiresInSeconds);
        if (tokens.refreshToken) {
            connection.refreshToken = tokens.refreshToken;
        }
        await connection.save();
        return tokens.accessToken;
    } catch (error) {
        if (error instanceof GoogleGrantRevokedError) {
            connection.requiresReconnect = true;
            await connection.save();
            throw new AppError('googleHealth.reconnectRequired', 409);
        }
        throw error;
    }
};

/**
 * Archives every source for the open day range, then recomputes the daily
 * metrics from the archive. The first run loads the full history.
 */
export const syncGoogleHealth = async (userId: string, controller: AbortController): Promise<SourceSyncResult[]> => {
    const { signal } = controller;
    const connection = await GoogleConnection.findOne({ userId });
    if (!connection || !(await User.exists({ _id: userId }).read('primary'))) {
        throw new AppError('googleHealth.notConnected', 404);
    }
    const accessToken = await ensureFreshAccessToken(connection, signal);
    // The abort signal only reaches this process; the missing connection stops any other one.
    const ensureActive = async (): Promise<void> => {
        if (!(await GoogleConnection.exists({ _id: connection._id }).read('primary'))) {
            controller.abort();
        }
        signal.throwIfAborted();
    };
    const today = todayCalendarDay();
    const isBackfill = !connection.archiveBackfilledAt || (connection.archiveBackfillVersion ?? 1) < BACKFILL_VERSION;
    const fromDay = addDays(today, -(isBackfill ? BACKFILL_DAYS : RESYNC_OVERLAP_DAYS));

    const results = await syncArchive(userId, { accessToken, signal, ensureActive }, fromDay, addDays(today, 1));
    const isRederive = (connection.derivedMetricsVersion ?? 0) < DERIVED_METRICS_VERSION;
    await deriveDailyMetrics(userId, isRederive ? addDays(today, -BACKFILL_DAYS) : fromDay, ensureActive);
    signal.throwIfAborted();
    connection.derivedMetricsVersion = DERIVED_METRICS_VERSION;

    connection.lastSyncAt = new Date();
    connection.lastSyncResults = results;
    if (isBackfill) {
        connection.archiveBackfilledAt = new Date();
        connection.archiveBackfillVersion = BACKFILL_VERSION;
    }
    await connection.save();
    return results;
};

/**
 * Starts a sync without waiting for it: a first backfill takes minutes, longer
 * than any HTTP request should stay open. The status reports `isSyncing`.
 */
export const startSync = (userId: string): boolean => {
    if (runningSyncs.has(userId)) {
        return false;
    }
    const controller = new AbortController();
    const finished = syncGoogleHealth(userId, controller)
        .then(() => undefined)
        .catch((error) => {
            if (!controller.signal.aborted) {
                logger.warn('Google Health sync failed', error instanceof Error ? error.message : error);
            }
        })
        .finally(() => runningSyncs.delete(userId));
    runningSyncs.set(userId, { controller, finished });
    return true;
};

export const syncAllConnections = async (): Promise<void> => {
    const connections = await GoogleConnection.find({ requiresReconnect: false }).select('userId');
    for (const connection of connections) {
        startSync(String(connection.userId));
    }
};
