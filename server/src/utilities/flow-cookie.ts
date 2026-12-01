import { CookieOptions, Request, Response } from 'express';
import { appConfig } from '../config/app.config';

const isHttps = appConfig.appUrl.startsWith('https://');
/** `__Host-` keeps sibling subdomains from planting the cookie; browsers require https for it. */
const COOKIE_PREFIX = isHttps ? '__Host-' : '';
const COOKIE_OPTIONS: CookieOptions = { httpOnly: true, secure: isHttps, sameSite: 'lax', path: '/' };

/**
 * Only what RFC 6265 allows around a cookie. `trim()` would also strip U+00A0,
 * and a planted "\u00a0__Host-…" cookie would then pass as the protected one.
 */
const COOKIE_PADDING = /^[ \t]+|[ \t]+$/g;

export const readCookie = (header: string | undefined, name: string): string | null => {
    const prefix = `${name}=`;
    const matches = (header ?? '')
        .split(';')
        .map((entry) => entry.replace(COOKIE_PADDING, ''))
        .filter((entry) => entry.startsWith(prefix));
    // Two cookies of one name mean something planted one of them: trust neither.
    return matches.length === 1 ? matches[0].slice(prefix.length) || null : null;
};

/** A short-lived cookie that ties an OAuth flow to the browser that started it. */
export const createFlowCookie = (name: string, lifetimeMs: number) => {
    const cookieName = `${COOKIE_PREFIX}${name}`;
    return {
        set: (res: Response, nonce: string): void => {
            res.cookie(cookieName, nonce, { ...COOKIE_OPTIONS, maxAge: lifetimeMs });
        },
        read: (req: Request): string | null => readCookie(req.headers.cookie, cookieName),
        clear: (res: Response): void => {
            res.clearCookie(cookieName, COOKIE_OPTIONS);
        }
    };
};
