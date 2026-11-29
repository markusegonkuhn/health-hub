import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateHomeAverage } from './blood-pressure.service';

test('drops the first day and averages the rest (ESH)', () => {
    const average = calculateHomeAverage([
        { measuredOn: '2026-11-01', systolic: 160, diastolic: 100, pulse: 80, followsProtocol: true },
        { measuredOn: '2026-11-02', systolic: 130, diastolic: 80, pulse: 60, followsProtocol: true },
        { measuredOn: '2026-11-03', systolic: 134, diastolic: 84, pulse: 62, followsProtocol: true }
    ]);
    assert.equal(average?.excludedDay, '2026-11-01');
    assert.equal(average?.systolic, 132);
    assert.equal(average?.diastolic, 82);
    assert.equal(average?.isElevated, false);
});

test('flags an average at 135/85 or above', () => {
    const average = calculateHomeAverage([{ measuredOn: '2026-11-01', systolic: 128, diastolic: 86, pulse: 70, followsProtocol: true }]);
    assert.equal(average?.excludedDay, null);
    assert.equal(average?.isElevated, true);
});

test('leaves readings taken against the protocol out of the average', () => {
    const average = calculateHomeAverage([
        { measuredOn: '2026-11-01', systolic: 150, diastolic: 95, pulse: 90, followsProtocol: false },
        { measuredOn: '2026-11-01', systolic: 120, diastolic: 78, pulse: 60, followsProtocol: true }
    ]);
    assert.equal(average?.systolic, 120);
    assert.equal(average?.skippedCount, 1);
});
