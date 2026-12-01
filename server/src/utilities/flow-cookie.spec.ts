import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCookie } from './flow-cookie';

test('reads exactly the named cookie', () => {
    assert.equal(readCookie('a=1; hh-signin=abc; b=2', 'hh-signin'), 'abc');
    assert.equal(readCookie('x-hh-signin=abc', 'hh-signin'), null);
    assert.equal(readCookie('hh-signin=', 'hh-signin'), null);
    assert.equal(readCookie(undefined, 'hh-signin'), null);
});

test('a duplicated cookie is not trusted', () => {
    assert.equal(readCookie('hh-signin=abc; hh-signin=planted', 'hh-signin'), null);
});

test('a name padded with other whitespace does not pass as the protected cookie', () => {
    for (const padding of ['\u00a0', '\u0085', '\ufeff', '\u2000', '\v', '\f']) {
        assert.equal(readCookie(`${padding}__Host-hh-sign-in=planted`, '__Host-hh-sign-in'), null);
    }
    assert.equal(readCookie('a=1;\t__Host-hh-sign-in=mine ', '__Host-hh-sign-in'), 'mine');
});
