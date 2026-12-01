import { setTimeout as delay } from 'timers/promises';

/**
 * Thin REST client for the Google Health API v4 (successor of the Fitbit Web
 * API, which Google switched off on 2 Nov 2026). Only reads.
 * Reference: https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints
 */

const API_BASE_URL = 'https://health.googleapis.com/v4/users/me';
const LIST_PAGE_SIZE = 10_000;
const ROLLUP_PAGE_SIZE = 10_000;
/** Safety net against a provider bug returning page tokens forever. */
const MAX_PAGES = 200;
const MAX_ATTEMPTS = 4;
const RETRY_BASE_DELAY_MS = 1000;
const RETRYABLE_STATUSES = new Set([429, 500, 503, 504]);
/** Google allows 300 requests per minute and user; this stays well below. */
const MIN_REQUEST_SPACING_MS = 250;

/** A sync's permission to read: the token, and the signal that ends it on disconnect or deletion. */
export interface GoogleAccess {
    accessToken: string;
    signal: AbortSignal;
    /** Throws once the connection is gone; asked before every write. */
    ensureActive: () => Promise<void>;
}

export type GoogleDataPoint = Record<string, unknown>;

export class GoogleHealthApiError extends Error {
    constructor(
        public readonly status: number,
        message: string
    ) {
        super(message);
    }
}

const wait = (milliseconds: number, signal: AbortSignal): Promise<void> => delay(milliseconds, undefined, { signal });

let nextRequestAllowedAt = 0;
const throttle = async (signal: AbortSignal): Promise<void> => {
    const now = Date.now();
    const slot = Math.max(now, nextRequestAllowedAt);
    nextRequestAllowedAt = slot + MIN_REQUEST_SPACING_MS;
    if (slot > now) {
        await wait(slot - now, signal);
    }
};

const callApi = async <ResponseBody>(
    { accessToken, signal }: GoogleAccess,
    url: string,
    init: RequestInit = {}
): Promise<ResponseBody> => {
    for (let attempt = 1; ; attempt += 1) {
        signal.throwIfAborted();
        await throttle(signal);
        const response = await fetch(url, {
            ...init,
            signal,
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...init.headers }
        });
        if (response.ok) {
            return (await response.json()) as ResponseBody;
        }
        if (RETRYABLE_STATUSES.has(response.status) && attempt < MAX_ATTEMPTS) {
            // Exponential backoff with jitter, as the rate-limit page asks.
            await wait(RETRY_BASE_DELAY_MS * 2 ** (attempt - 1) * (1 + Math.random()), signal);
            continue;
        }
        throw new GoogleHealthApiError(response.status, (await response.text()).slice(0, 500));
    }
};

/** `daily-resting-heart-rate` → `daily_resting_heart_rate` (filter syntax). */
export const toSnakeCase = (dataType: string): string => dataType.replace(/-/g, '_');
/** `daily-resting-heart-rate` → `dailyRestingHeartRate` (JSON key). */
export const toCamelCase = (dataType: string): string =>
    dataType.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());

/** All points matching an AIP-160 filter, following page tokens. */
export const listDataPoints = async (
    access: GoogleAccess,
    dataType: string,
    filter: string
): Promise<GoogleDataPoint[]> => {
    const dataPoints: GoogleDataPoint[] = [];
    let pageToken = '';
    for (let page = 0; page < MAX_PAGES; page += 1) {
        const query = new URLSearchParams({ pageSize: String(LIST_PAGE_SIZE), filter });
        if (pageToken) {
            query.set('pageToken', pageToken);
        }
        const body = await callApi<{ dataPoints?: GoogleDataPoint[]; nextPageToken?: string }>(
            access,
            `${API_BASE_URL}/dataTypes/${dataType}/dataPoints?${query.toString()}`
        );
        dataPoints.push(...(body.dataPoints ?? []));
        pageToken = body.nextPageToken ?? '';
        if (!pageToken) {
            break;
        }
    }
    return dataPoints;
};

/** Fixed-window aggregates (e.g. one heart rate value per minute) between two instants. */
export const rollUp = async (
    access: GoogleAccess,
    dataType: string,
    start: Date,
    end: Date,
    windowSeconds: number
): Promise<GoogleDataPoint[]> => {
    const dataPoints: GoogleDataPoint[] = [];
    let pageToken = '';
    for (let page = 0; page < MAX_PAGES; page += 1) {
        const body = await callApi<{ rollupDataPoints?: GoogleDataPoint[]; nextPageToken?: string }>(
            access,
            `${API_BASE_URL}/dataTypes/${dataType}/dataPoints:rollUp`,
            {
                method: 'POST',
                body: JSON.stringify({
                    range: { startTime: start.toISOString(), endTime: end.toISOString() },
                    windowSize: `${windowSeconds}s`,
                    pageSize: ROLLUP_PAGE_SIZE,
                    ...(pageToken ? { pageToken } : {})
                })
            }
        );
        dataPoints.push(...(body.rollupDataPoints ?? []));
        pageToken = body.nextPageToken ?? '';
        if (!pageToken) {
            break;
        }
    }
    return dataPoints;
};

const toCivilDate = (day: string): { year: number; month: number; day: number } => {
    const [year, month, dayOfMonth] = day.split('-').map(Number);
    return { year, month, day: dayOfMonth };
};

/** One aggregate per calendar day, from `fromDay` (inclusive) to `toDayExclusive`. */
export const dailyRollUp = async (
    access: GoogleAccess,
    dataType: string,
    fromDay: string,
    toDayExclusive: string
): Promise<GoogleDataPoint[]> => {
    const body = await callApi<{ rollupDataPoints?: GoogleDataPoint[] }>(
        access,
        `${API_BASE_URL}/dataTypes/${dataType}/dataPoints:dailyRollUp`,
        {
            method: 'POST',
            body: JSON.stringify({
                range: {
                    start: { date: toCivilDate(fromDay), time: { hours: 0 } },
                    end: { date: toCivilDate(toDayExclusive), time: { hours: 0 } }
                },
                windowSizeDays: 1
            })
        }
    );
    return body.rollupDataPoints ?? [];
};
