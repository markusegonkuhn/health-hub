import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyLoadFromMinutes, loadTrend, observedMaxHeartRate, zoneFor } from './training-load';

test('zones are shares of the maximum heart rate', () => {
    assert.equal(zoneFor(90, 200), null);
    assert.equal(zoneFor(100, 200), 1);
    assert.equal(zoneFor(139, 200), 2);
    assert.equal(zoneFor(185, 200), 5);
});

test('Edwards TRIMP weights each minute by its zone; daily life below 50 % does not count', () => {
    const minutes = [...new Array(600).fill(70), ...new Array(20).fill(150), ...new Array(10).fill(175)];
    const load = dailyLoadFromMinutes(minutes, 192);
    // 150/192 = 78 % → zone 3, 175/192 = 91 % → zone 5
    assert.deepEqual(load.zoneMinutes, [0, 0, 20, 0, 10]);
    assert.equal(load.trimp, 20 * 3 + 10 * 5);
});

test('implausible minutes are ignored', () => {
    assert.equal(dailyLoadFromMinutes([0, 260, 150], 192).trimp, 3);
});

test('the observed maximum ignores a single spike', () => {
    assert.equal(observedMaxHeartRate([214, 192, 188, 170]), 192);
    assert.equal(observedMaxHeartRate([240, 192, 188]), 188);
    assert.equal(observedMaxHeartRate([180]), null);
});

test('trend compares the last 7 days with the last 28', () => {
    assert.equal(loadTrend(140, 100), 'rising');
    assert.equal(loadTrend(100, 100), 'steady');
    assert.equal(loadTrend(60, 100), 'falling');
});
