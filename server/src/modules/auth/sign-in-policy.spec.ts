import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideGoogleSignIn, SignInFacts } from './sign-in-policy';

const base: SignInFacts = {
    mode: 'owner',
    ownerEmail: 'owner@example.com',
    email: 'owner@example.com',
    googleSubject: 'g-1',
    existingUser: { googleSubject: 'g-1' },
    hasOpenInvitation: false
};

test('owner mode lets only the owner in', () => {
    assert.equal(decideGoogleSignIn(base), 'signInExisting');
    assert.equal(decideGoogleSignIn({ ...base, email: 'friend@example.com', existingUser: null }), 'denied');
    assert.equal(
        decideGoogleSignIn({ ...base, email: 'friend@example.com', existingUser: { googleSubject: 'g-2' }, googleSubject: 'g-2' }),
        'denied'
    );
});

test('invite mode creates an account only for an open invitation', () => {
    const stranger = { ...base, mode: 'invite' as const, email: 'friend@example.com', existingUser: null };
    assert.equal(decideGoogleSignIn(stranger), 'denied');
    assert.equal(decideGoogleSignIn({ ...stranger, hasOpenInvitation: true }), 'createMember');
});

test('open mode creates an account for anyone verified by Google', () => {
    assert.equal(decideGoogleSignIn({ ...base, mode: 'open', email: 'new@example.com', existingUser: null }), 'createMember');
});

test('an account stays bound to its first Google account', () => {
    assert.equal(decideGoogleSignIn({ ...base, googleSubject: 'g-other' }), 'otherGoogleAccount');
    assert.equal(decideGoogleSignIn({ ...base, existingUser: {} }), 'signInExisting');
});
