import { HydratedDocument, model, Schema, Types } from 'mongoose';

/** Outcome of one archive source in the latest sync. */
export interface SourceSyncResult {
    source: string;
    storedDays: number;
    pointCount: number;
    errorMessage?: string;
}

export interface GoogleConnectionRecord {
    userId: Types.ObjectId;
    accessToken: string;
    refreshToken: string;
    accessTokenExpiresAt: Date;
    grantedScopes: string[];
    connectedAt: Date;
    /** Set when Google rejects the refresh token (Testing-mode apps: after 7 days). */
    requiresReconnect: boolean;
    /** Set once the full history has been loaded; later syncs only fetch the last days. */
    archiveBackfilledAt?: Date;
    /** Version of the backfill logic that last completed; a newer version loads the history again. */
    archiveBackfillVersion?: number;
    /** Version of the metric derivation that last ran over the full history. */
    derivedMetricsVersion?: number;
    lastSyncAt?: Date;
    lastSyncResults: SourceSyncResult[];
    createdAt: Date;
    updatedAt: Date;
}

const sourceSyncResultSchema = new Schema<SourceSyncResult>(
    {
        source: { type: String, required: true },
        storedDays: { type: Number, required: true },
        pointCount: { type: Number, default: 0 },
        errorMessage: { type: String }
    },
    { _id: false }
);

const googleConnectionSchema = new Schema<GoogleConnectionRecord>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
        accessToken: { type: String, required: true },
        refreshToken: { type: String, required: true },
        accessTokenExpiresAt: { type: Date, required: true },
        grantedScopes: { type: [String], default: [] },
        connectedAt: { type: Date, required: true },
        requiresReconnect: { type: Boolean, default: false },
        archiveBackfilledAt: { type: Date },
        archiveBackfillVersion: { type: Number },
        derivedMetricsVersion: { type: Number },
        lastSyncAt: { type: Date },
        lastSyncResults: { type: [sourceSyncResultSchema], default: [] }
    },
    { timestamps: true, collection: 'google_connections' }
);

export type GoogleConnectionDocument = HydratedDocument<GoogleConnectionRecord>;

export const GoogleConnection = model<GoogleConnectionRecord>('GoogleConnection', googleConnectionSchema);
