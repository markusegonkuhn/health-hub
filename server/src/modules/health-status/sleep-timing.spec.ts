import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bedtimeVariability, onsetOnEveningScale } from './sleep-timing';

test('bedtimes after midnight stay next to those before it', () => {
    assert.equal(onsetOnEveningScale(23 * 60 + 30), 1410);
    assert.equal(onsetOnEveningScale(30), 1470);
});

test('variability needs enough nights and ignores nights outside the window', () => {
    const onsets = [
        { day: '2026-11-01', minutes: 1410 },
        { day: '2026-11-02', minutes: 1470 },
        { day: '2026-11-03', minutes: 1410 },
        { day: '2026-11-04', minutes: 1470 },
        { day: '2026-10-01', minutes: 1800 },
    ];
    assert.equal(bedtimeVariability(onsets, '2026-11-01', '2026-11-30', 7), null);
    assert.equal(Math.round(bedtimeVariability(onsets, '2026-11-01', '2026-11-30', 4) ?? 0), 35);
});
