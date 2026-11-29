import path from 'path';

const DEFAULT_PORT = 4330;
/** Behind a reverse proxy on the same machine; set HOST=0.0.0.0 only without one. */
const DEFAULT_HOST = '127.0.0.1';
/** Number of proxies in front of the server whose X-Forwarded-For may be trusted. */
const DEFAULT_TRUSTED_PROXIES = 1;

const readList = (value: string | undefined, fallback: string): string[] =>
    (value || fallback)
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);

export const REGISTRATION_MODES = ['owner', 'invite', 'open'] as const;
export type RegistrationMode = (typeof REGISTRATION_MODES)[number];

/** owner: only OWNER_EMAIL (self-hosting). invite: invited emails. open: anyone with Google. */
const readRegistrationMode = (value: string | undefined): RegistrationMode =>
    REGISTRATION_MODES.includes(value as RegistrationMode) ? (value as RegistrationMode) : 'owner';

const appUrl = (process.env.APP_URL || 'http://localhost:4200').replace(/\/$/, '');

export const appConfig = {
    port: Number(process.env.PORT) || DEFAULT_PORT,
    host: process.env.HOST || DEFAULT_HOST,
    trustedProxies: process.env.TRUST_PROXY === undefined ? DEFAULT_TRUSTED_PROXIES : Number(process.env.TRUST_PROXY),
    mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/healthhub',
    /** No fallback: the server refuses to start without one (config-check.ts). */
    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
    corsOrigins: readList(process.env.CORS_ORIGINS, 'http://localhost:4200'),
    /** Public origin of the PWA; OAuth callbacks land there and redirect back into it. */
    appUrl,
    timezone: process.env.TZ_NAME || 'Europe/Berlin',
    registrationMode: readRegistrationMode(process.env.REGISTRATION_MODE),
    /** Where the landing page sends people who want to host it themselves. */
    repositoryUrl: (process.env.PUBLIC_REPOSITORY_URL || 'https://github.com/markusegonkuhn/health-hub').trim(),
    /** Shown on the login and consent pages; required by law once others sign up. */
    legal: {
        imprintUrl: (process.env.IMPRINT_URL || '').trim(),
        privacyUrl: (process.env.PRIVACY_URL || '').trim()
    },
    /** Single-user app: the owner account is created from these on first start. */
    owner: {
        email: (process.env.OWNER_EMAIL || '').trim().toLowerCase(),
        password: process.env.OWNER_PASSWORD || '',
        /** For age-based fitness thresholds; null leaves them out. */
        birthYear: Number(process.env.OWNER_BIRTH_YEAR) || null
    },
    /** Photos of the blood pressure display, kept for traceability. */
    photoDirectory: path.resolve(process.env.PHOTO_DIR || 'data/bp-photos'),
    anthropic: {
        apiKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
        model: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5'
    },
    google: {
        clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
        clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
        redirectUri: process.env.GOOGLE_REDIRECT_URI || `${appUrl}/api/google-health/callback`,
        signInRedirectUri: `${appUrl}/api/auth/google/callback`,
        syncCron: process.env.GOOGLE_SYNC_CRON || '17 * * * *',
        /** How far back the first sync reaches; later syncs only fetch the gap. */
        initialSyncDays: Number(process.env.GOOGLE_INITIAL_SYNC_DAYS) || 60
    }
};

export const isPhotoRecognitionEnabled = (): boolean => appConfig.anthropic.apiKey !== '';

export const isGoogleHealthConfigured = (): boolean =>
    appConfig.google.clientId !== '' && appConfig.google.clientSecret !== '';
