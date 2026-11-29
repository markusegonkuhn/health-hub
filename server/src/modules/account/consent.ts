import { UserRecord } from '../../models/user.model';

/**
 * Raise this whenever the consent text in the app changes; every member then
 * has to accept the new version before their data is touched again.
 */
export const CURRENT_CONSENT_VERSION = '2026-11-29';

/** The admin runs the instance and is the controller, so only members are asked. */
export const needsConsent = (user: Pick<UserRecord, 'role' | 'consentVersion'>): boolean =>
    user.role !== 'admin' && user.consentVersion !== CURRENT_CONSENT_VERSION;
