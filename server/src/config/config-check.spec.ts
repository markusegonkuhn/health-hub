import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findInsecureSettings } from './config-check';

test('a missing, short or known default secret blocks the start', () => {
    assert.equal(findInsecureSettings({ jwtSecret: '' }).length, 1);
    assert.equal(findInsecureSettings({ jwtSecret: 'short' }).length, 1);
    assert.equal(findInsecureSettings({ jwtSecret: 'change-me-in-production' }).length, 1);
});

test('a long random secret passes', () => {
    assert.deepEqual(findInsecureSettings({ jwtSecret: 'a'.repeat(96) }), []);
});
