import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toSessionUserId } from './auth.middleware';

const USER_ID = '6b0b6618cb28281cc309597c';

test('a session token names one user id', () => {
    assert.equal(toSessionUserId({ sub: USER_ID }), USER_ID);
});

test('a query object as subject is rejected, so it never reaches findById', () => {
    assert.equal(toSessionUserId({ sub: { $ne: null } }), null);
    assert.equal(toSessionUserId({ sub: 'not-an-id' }), null);
    assert.equal(toSessionUserId({}), null);
});

test('an OAuth state token never opens a session', () => {
    assert.equal(toSessionUserId({ sub: USER_ID, purpose: 'google-health-connect' }), null);
});
