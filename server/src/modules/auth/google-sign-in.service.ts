import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { appConfig, isGoogleHealthConfigured } from '../../config/app.config';
import { SignInCode } from '../../models/sign-in-code.model';
import { User } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { createNonce, hashSecret, isOAuthStateValid, signOAuthState, toCodeChallenge } from '../../utilities/oauth-state';
import { AuthResult, issueToken, resolveGoogleUser, toAuthenticatedUserPayload } from './auth.service';

/** Sign-in needs nothing but the verified address; health data is a separate consent. */
const SIGN_IN_SCOPES = ['openid', 'email'];
const STATE_PURPOSE = 'google-sign-in';
export const SIGN_IN_STATE_LIFETIME_MS = 10 * 60 * 1000;
const STATE_LIFETIME = SIGN_IN_STATE_LIFETIME_MS / 1000;
const SIGN_IN_CODE_LIFETIME_MS = 60 * 1000;

const createClient = (): OAuth2Client =>
    new OAuth2Client({
        clientId: appConfig.google.clientId,
        clientSecret: appConfig.google.clientSecret,
        redirectUri: appConfig.google.signInRedirectUri
    });

/** `nonce` stays in a cookie of the browser that starts; only its hash goes into the state. */
export const createGoogleSignInUrl = (nonce: string): string => {
    if (!isGoogleHealthConfigured()) {
        throw new AppError('googleHealth.notConfigured', 503);
    }
    const state = signOAuthState({ purpose: STATE_PURPOSE, nonce }, appConfig.jwtSecret, STATE_LIFETIME);
    return createClient().generateAuthUrl({
        scope: SIGN_IN_SCOPES,
        state,
        prompt: 'select_account',
        code_challenge: toCodeChallenge(nonce),
        code_challenge_method: CodeChallengeMethod.S256
    });
};

/**
 * Exchanges Google's code, verifies the ID token and lets in whoever the
 * registration mode allows. Returns a one-time code for the PWA rather than a
 * session token: a token in a link could sign someone into a foreign account.
 */
export const completeGoogleSignIn = async (code: string, state: string, nonce: string | null): Promise<string> => {
    if (!nonce || !isOAuthStateValid(state, { purpose: STATE_PURPOSE, nonce }, appConfig.jwtSecret)) {
        throw new AppError('googleHealth.invalidState', 400);
    }
    const client = createClient();
    const { tokens } = await client.getToken({ code, codeVerifier: nonce });
    if (!tokens.id_token) {
        throw new AppError('auth.googleSignInFailed', 401);
    }
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: appConfig.google.clientId });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true || !payload.sub) {
        throw new AppError('auth.googleSignInFailed', 401);
    }
    const user = await resolveGoogleUser(payload.email, payload.sub);
    const signInCode = createNonce();
    await SignInCode.create({
        codeHash: hashSecret(signInCode),
        nonceHash: hashSecret(nonce),
        userId: user._id,
        expiresAt: new Date(Date.now() + SIGN_IN_CODE_LIFETIME_MS)
    });
    return signInCode;
};

/** Redeemable once, shortly after the callback, and only by the browser that started the sign-in. */
export const redeemSignInCode = async (signInCode: string, nonce: string | null): Promise<AuthResult> => {
    const redeemed = nonce
        ? await SignInCode.findOneAndDelete({
              codeHash: hashSecret(signInCode),
              nonceHash: hashSecret(nonce),
              expiresAt: { $gt: new Date() }
          })
        : null;
    const user = redeemed ? await User.findById(redeemed.userId) : null;
    if (!user) {
        throw new AppError('googleHealth.invalidState', 401);
    }
    return { token: issueToken(user), user: toAuthenticatedUserPayload(user) };
};
