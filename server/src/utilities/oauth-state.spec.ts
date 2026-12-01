import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import { createNonce, hashSecret, isOAuthStateValid, signOAuthState, toCodeChallenge } from './oauth-state';

const SECRET = 'a'.repeat(64);
const attacker = { purpose: 'connect', nonce: createNonce(), subject: 'attacker' };
const state = signOAuthState(attacker, SECRET, '10m');

test('the browser and user that started the flow may finish it', () => {
    assert.equal(isOAuthStateValid(state, attacker, SECRET), true);
});

test('a forwarded link fails in another browser, with or without a cookie of its own', () => {
    assert.equal(isOAuthStateValid(state, { ...attacker, nonce: null }, SECRET), false);
    assert.equal(isOAuthStateValid(state, { ...attacker, nonce: '' }, SECRET), false);
    assert.equal(isOAuthStateValid(state, { ...attacker, nonce: createNonce() }, SECRET), false);
});

test('another signed-in user cannot finish the flow', () => {
    assert.equal(isOAuthStateValid(state, { ...attacker, subject: 'victim' }, SECRET), false);
    assert.equal(isOAuthStateValid(state, { ...attacker, subject: undefined }, SECRET), false);
});

test('a state only works for its own purpose', () => {
    assert.equal(isOAuthStateValid(state, { ...attacker, purpose: 'sign-in' }, SECRET), false);
});

test('expired, foreign and nonce-less states are refused', () => {
    assert.equal(isOAuthStateValid(signOAuthState(attacker, SECRET, '-1s'), attacker, SECRET), false);
    assert.equal(isOAuthStateValid(signOAuthState(attacker, 'b'.repeat(64), '10m'), attacker, SECRET), false);
    const withoutNonce = jwt.sign({ purpose: 'connect', sub: 'attacker' }, SECRET);
    assert.equal(isOAuthStateValid(withoutNonce, attacker, SECRET), false);
    assert.equal(isOAuthStateValid('not-a-token', attacker, SECRET), false);
});

test('the state carries the hash, never the nonce', () => {
    const payload = JSON.stringify(jwt.decode(state));
    assert.ok(payload.includes(hashSecret(attacker.nonce)));
    assert.ok(!payload.includes(attacker.nonce));
});

test('the code challenge matches RFC 7636, and a nonce is a valid verifier', () => {
    assert.equal(
        toCodeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
        'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    );
    assert.match(createNonce(), /^[A-Za-z0-9_-]{43}$/);
});
