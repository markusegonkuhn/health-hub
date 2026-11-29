import { RegistrationMode } from '../../config/app.config';

export type SignInDecision = 'signInExisting' | 'createMember' | 'denied' | 'otherGoogleAccount';

export interface SignInFacts {
    mode: RegistrationMode;
    ownerEmail: string;
    email: string;
    /** The Google account id of the sign-in attempt. */
    googleSubject: string;
    /** The account already stored for this email, if any. */
    existingUser: { googleSubject?: string } | null;
    hasOpenInvitation: boolean;
}

/**
 * Who may sign in with Google. An existing account stays bound to the first
 * Google account that used it, so a recycled address cannot take it over.
 */
export const decideGoogleSignIn = (facts: SignInFacts): SignInDecision => {
    const { existingUser } = facts;
    if (existingUser) {
        if (existingUser.googleSubject && existingUser.googleSubject !== facts.googleSubject) {
            return 'otherGoogleAccount';
        }
        if (facts.mode === 'owner' && facts.email !== facts.ownerEmail) {
            return 'denied';
        }
        return 'signInExisting';
    }
    if (facts.mode === 'open' || (facts.mode === 'invite' && facts.hasOpenInvitation)) {
        return 'createMember';
    }
    return 'denied';
};
