import { createHash, randomBytes } from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';

const NONCE_BYTES = 32;
const STATE_ALGORITHM = 'HS256';

export interface OAuthStateExpectation {
    purpose: string;
    /** The secret kept in a cookie of the browser that started the flow. */
    nonce: string;
    /** The signed-in user who started the flow; left out where nobody is signed in yet. */
    subject?: string;
}

export const createNonce = (): string => randomBytes(NONCE_BYTES).toString('base64url');

export const hashSecret = (secret: string): string => createHash('sha256').update(secret).digest('hex');

/**
 * PKCE (S256) with the cookie nonce as verifier: Google only redeems the code
 * for the browser that started the flow, even if someone else gets hold of it.
 */
export const toCodeChallenge = (nonce: string): string => createHash('sha256').update(nonce).digest('base64url');

/** Only the hash travels through Google, so seeing a state never reveals the cookie. */
export const signOAuthState = (
    { purpose, nonce, subject }: OAuthStateExpectation,
    secret: string,
    lifetime: SignOptions['expiresIn']
): string =>
    jwt.sign({ purpose, nonceHash: hashSecret(nonce), ...(subject ? { sub: subject } : {}) }, secret, {
        algorithm: STATE_ALGORITHM,
        expiresIn: lifetime
    });

/**
 * A signature alone proves that we issued the state, not that this browser
 * asked for it. Purpose, browser and user must all match.
 */
export const isOAuthStateValid = (
    state: string,
    { purpose, nonce, subject }: Omit<OAuthStateExpectation, 'nonce'> & { nonce: string | null },
    secret: string
): boolean => {
    if (!nonce) {
        return false;
    }
    try {
        const claims = jwt.verify(state, secret, { algorithms: [STATE_ALGORITHM] }) as Record<string, unknown>;
        return claims.purpose === purpose && claims.nonceHash === hashSecret(nonce) && claims.sub === subject;
    } catch {
        return false;
    }
};
