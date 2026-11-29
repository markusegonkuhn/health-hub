import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAILY_METRIC_DEFINITIONS } from './daily-metrics.definitions';

const definitionFor = (dataType: string) => DAILY_METRIC_DEFINITIONS.find((definition) => definition.dataType === dataType)!;

test('resting heart rate: int64 string value and date object', () => {
    const extracted = definitionFor('daily-resting-heart-rate').extract({
        dailyRestingHeartRate: { date: { year: 2026, month: 11, day: 3 }, beatsPerMinute: '54' }
    });
    assert.deepEqual(extracted, { day: '2026-11-03', value: 54 });
});

test('HRV: nightly RMSSD from the daily summary', () => {
    const extracted = definitionFor('daily-heart-rate-variability').extract({
        dailyHeartRateVariability: { date: '2026-11-03', averageHeartRateVariabilityMilliseconds: 41.7 }
    });
    assert.deepEqual(extracted, { day: '2026-11-03', value: 41.7 });
});

test('skin temperature: nightly minus baseline', () => {
    const extracted = definitionFor('daily-sleep-temperature-derivations').extract({
        dailySleepTemperatureDerivations: {
            date: { year: 2026, month: 11, day: 3 },
            nightlyTemperatureCelsius: 34.9,
            baselineTemperatureCelsius: 34.3
        }
    });
    assert.equal(extracted?.day, '2026-11-03');
    assert.ok(Math.abs((extracted?.value ?? 0) - 0.6) < 1e-9);
});

test('sleep: minutes asleep on the civil end day', () => {
    const extracted = definitionFor('sleep').extract({
        sleep: {
            interval: { civilEndTime: { date: { year: 2026, month: 11, day: 4 }, time: { hours: 6 } } },
            summary: { minutesAsleep: '412' }
        }
    });
    assert.deepEqual(extracted, { day: '2026-11-04', value: 412 });
});

test('steps: daily rollup sum', () => {
    const extracted = definitionFor('steps').extract({
        civilStartTime: { date: { year: 2026, month: 11, day: 3 } },
        steps: { countSum: '8430' }
    });
    assert.deepEqual(extracted, { day: '2026-11-03', value: 8430 });
});

test('unknown shape yields nothing instead of a wrong value', () => {
    assert.equal(definitionFor('daily-resting-heart-rate').extract({ somethingElse: {} }), null);
});
