import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageFactor, evaluateCycleTest } from './cycle-test';

const steadySamples = (minuteFive: number, minuteSix: number) =>
    Array.from({ length: 360 }, (_, second) => ({
        offsetMs: second * 1000,
        bpm: second < 240 ? 120 : second < 300 ? minuteFive : minuteSix,
    }));

test('age factor follows Åstrand and interpolates', () => {
    assert.equal(ageFactor(25), 1);
    assert.ok(Math.abs(ageFactor(37) - 0.854) < 0.001);
});

test('a valid test gives a plausible VO2max', () => {
    const result = evaluateCycleTest(steadySamples(148, 150), 150, 66, 37);
    assert.equal(result.problem, null);
    assert.equal(result.steadyHeartRate, 149);
    // 150 W at 66 kg: ACSM 2.11 L/min, × 134/88 × 0.854 ≈ 2.74 L/min ≈ 41.6 ml/kg/min
    assert.ok(result.vo2maxMlPerKgMin! > 40 && result.vo2maxMlPerKgMin! < 43);
});

test('no steady state or a heart rate outside 125–170 gives no value', () => {
    assert.equal(evaluateCycleTest(steadySamples(140, 150), 150, 66, 37).problem, 'notSteady');
    assert.equal(evaluateCycleTest(steadySamples(115, 116), 100, 66, 37).problem, 'heartRateTooLow');
    assert.equal(evaluateCycleTest(steadySamples(140, 141).slice(0, 200), 150, 66, 37).problem, 'tooShort');
});
