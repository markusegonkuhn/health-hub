import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePrematureBeatShare, calculateRmssd, removeRrArtefacts } from './rr-analysis';

test('removes implausible intervals and jumps above 20 %', () => {
    const cleaned = removeRrArtefacts([800, 810, 250, 1200, 820, 2500, 815]);
    assert.deepEqual(cleaned.intervalsMs, [800, 810, 820, 815]);
    assert.equal(cleaned.removedCount, 3);
});

test('RMSSD of an alternating series equals the step size', () => {
    const series = Array.from({ length: 40 }, (_, index) => (index % 2 === 0 ? 800 : 840));
    assert.equal(calculateRmssd(series), 40);
});

test('RMSSD needs enough beats', () => {
    assert.equal(calculateRmssd([800, 810, 820]), null);
});

const steadyBeats = (count: number): number[] => Array.from({ length: count }, (_, index) => 1000 + (index % 2) * 40);

test('premature beats: a short-long pair counts once', () => {
    const beats = steadyBeats(100);
    beats.splice(50, 2, 700, 1300);
    assert.equal(calculatePrematureBeatShare(beats), 1 / 100);
});

test('premature beats: lost contact (implausible values) is not counted', () => {
    const beats = steadyBeats(100);
    beats.splice(30, 2, 302, 2073);
    assert.equal(calculatePrematureBeatShare(beats), 0);
});

test('premature beats: slow breathing swings at rest are not counted', () => {
    const beats = Array.from({ length: 120 }, (_, index) => Math.round(1150 + 120 * Math.sin(index / 2.5)));
    assert.equal(calculatePrematureBeatShare(beats), 0);
});
