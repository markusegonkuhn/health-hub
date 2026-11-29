import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { appConfig, isGoogleHealthConfigured } from '../../config/app.config';
import { AppError } from '../../utilities/app-error';
import { AuthResult, issueToken, resolveGoogleUser, toAuthenticatedUserPayload } from './auth.service';
import { JWT_ALGORITHM } from './auth.middleware';

/** Sign-in needs nothing but the verified address; health data is a separate consent. */
const SIGN_IN_SCOPES = ['openid', 'email'];
const STATE_PURPOSE = 'google-sign-in';
const STATE_LIFETIME = '10m';

const createClient = (): OAuth2Client =>
    new OAuth2Client({
        clientId: appConfig.google.clientId,
        clientSecret: appConfig.google.clientSecret,
        redirectUri: appConfig.google.signInRedirectUri
    });

export const createGoogleSignInUrl = (): string => {
    if (!isGoogleHealthConfigured()) {
        throw new AppError('googleHealth.notConfigured', 503);
    }
    const state = jwt.sign({ purpose: STATE_PURPOSE }, appConfig.jwtSecret, { expiresIn: STATE_LIFETIME });
    return createClient().generateAuthUrl({ scope: SIGN_IN_SCOPES, state, prompt: 'select_account' });
};

const assertValidState = (state: string): void => {
    try {
        const decoded = jwt.verify(state, appConfig.jwtSecret, { algorithms: [JWT_ALGORITHM] }) as { purpose?: string };
        if (decoded.purpose !== STATE_PURPOSE) {
            throw new Error('Wrong state purpose');
        }
    } catch {
        throw new AppError('googleHealth.invalidState', 400);
    }
};

/** Exchanges the code, verifies Google's ID token and lets in whoever the registration mode allows. */
export const completeGoogleSignIn = async (code: string, state: string): Promise<AuthResult> => {
    assertValidState(state);
    const client = createClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
        throw new AppError('auth.googleSignInFailed', 401);
    }
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: appConfig.google.clientId });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true || !payload.sub) {
        throw new AppError('auth.googleSignInFailed', 401);
    }
    const user = await resolveGoogleUser(payload.email, payload.sub);
    return { token: issueToken(user), user: toAuthenticatedUserPayload(user) };
};
