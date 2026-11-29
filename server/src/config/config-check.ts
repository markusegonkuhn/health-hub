/** Shipped in earlier versions as a fallback; a token signed with it must never be accepted. */
const KNOWN_DEFAULT_SECRET = 'change-me-in-production';
/** 32 bytes of entropy; `openssl rand -hex 48` gives 96 characters. */
const MIN_JWT_SECRET_LENGTH = 32;

/** Reasons the server must not start; empty when the configuration is safe. */
export const findInsecureSettings = (settings: { jwtSecret: string }): string[] => {
    const problems: string[] = [];
    if (settings.jwtSecret.length < MIN_JWT_SECRET_LENGTH || settings.jwtSecret === KNOWN_DEFAULT_SECRET) {
        problems.push(
            `JWT_SECRET must be set to a random value of at least ${MIN_JWT_SECRET_LENGTH} characters (openssl rand -hex 48)`
        );
    }
    return problems;
};
