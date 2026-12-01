import { appConfig } from '../../config/app.config';

const AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const REVOCATION_ENDPOINT = 'https://oauth2.googleapis.com/revoke';

/** Read-only scopes for everything the dashboard shows (developers.google.com/health/scopes). */
export const GOOGLE_HEALTH_SCOPES = [
    'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
    'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
    'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly'
];

export interface GoogleTokenSet {
    accessToken: string;
    refreshToken?: string;
    expiresInSeconds: number;
    grantedScopes: string[];
}

/** Google answers `invalid_grant` once a refresh token is expired or revoked. */
export class GoogleGrantRevokedError extends Error {}

interface TokenEndpointResponse {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
    error?: string;
    error_description?: string;
}

export const buildAuthorizationUrl = (state: string, codeChallenge: string): string => {
    const query = new URLSearchParams({
        client_id: appConfig.google.clientId,
        redirect_uri: appConfig.google.redirectUri,
        response_type: 'code',
        scope: GOOGLE_HEALTH_SCOPES.join(' '),
        // offline + consent: otherwise Google issues no refresh token on a re-connect.
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        state
    });
    return `${AUTHORIZATION_ENDPOINT}?${query.toString()}`;
};

/** A hanging Google endpoint must not hold up a sign-off or a deletion. */
const REQUEST_TIMEOUT_MS = 10_000;

const requestTokens = async (body: Record<string, string>, signal?: AbortSignal): Promise<GoogleTokenSet> => {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const response = await fetch(TOKEN_ENDPOINT, {
        method: 'POST',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: appConfig.google.clientId,
            client_secret: appConfig.google.clientSecret,
            ...body
        })
    });
    const payload = (await response.json()) as TokenEndpointResponse;
    if (!response.ok) {
        if (payload.error === 'invalid_grant') {
            throw new GoogleGrantRevokedError(payload.error_description ?? payload.error);
        }
        throw new Error(`Google token endpoint ${response.status}: ${payload.error ?? 'unknown error'}`);
    }
    return {
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token,
        expiresInSeconds: payload.expires_in,
        grantedScopes: (payload.scope ?? '').split(' ').filter(Boolean)
    };
};

export const exchangeAuthorizationCode = (code: string, codeVerifier: string): Promise<GoogleTokenSet> =>
    requestTokens({
        code,
        code_verifier: codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: appConfig.google.redirectUri
    });

export const refreshAccessToken = (refreshToken: string, signal: AbortSignal): Promise<GoogleTokenSet> =>
    requestTokens({ refresh_token: refreshToken, grant_type: 'refresh_token' }, signal);

export const revokeToken = async (token: string): Promise<void> => {
    const response = await fetch(REVOCATION_ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token })
    });
    if (!response.ok) {
        throw new Error(`Google revocation endpoint ${response.status}`);
    }
};
