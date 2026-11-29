import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SampleType } from '../../models/health-sample.model';
import { addDays } from '../../utilities/calendar-date';
import { assessNight, buildEarlyWarning, levelFor, SignalDeviation } from './early-warning.service';

const TODAY = '2026-11-29';

/** 60 baseline nights alternating around a center, then the night to assess. */
const series = (center: number, spread: number, tonight: number | null, lastDay = TODAY): Map<string, number> => {
    const values = new Map<string, number>();
    for (let offset = 60; offset >= 1; offset -= 1) {
        values.set(addDays(lastDay, -offset), center + (offset % 2 === 0 ? spread : -spread));
    }
    if (tonight !== null) {
        values.set(lastDay, tonight);
    }
    return values;
};

const signal = (unfavourableZ: number): SignalDeviation => ({
    type: 'resting-heart-rate',
    value: 0,
    usual: 0,
    unfavourableZ
});

test('levels: one notable signal is noise, two are attention, a strong pair is a warning', () => {
    assert.equal(levelFor([signal(1.2), signal(0.3)]), 'normal');
    assert.equal(levelFor([signal(1.2), signal(1.1)]), 'attention');
    assert.equal(levelFor([signal(2.4)]), 'attention');
    assert.equal(levelFor([signal(2.4), signal(1.1)]), 'warning');
    assert.equal(levelFor([signal(1.1), signal(1.1), signal(1.1)]), 'warning');
});

test('infection pattern: resting HR up, HRV down, temperature up', () => {
    const night = assessNight(
        new Map<SampleType, Map<string, number>>([
            ['resting-heart-rate', series(55, 2, 62)],
            ['heart-rate-variability', series(50, 6, 30)],
            ['skin-temperature-deviation', series(0, 0.2, 0.6)]
        ]),
        TODAY
    );
    assert.equal(night?.level, 'warning');
    const hrv = night!.signals.find((entry) => entry.type === 'heart-rate-variability')!;
    assert.ok(hrv.unfavourableZ > 2, 'a lower HRV counts as unfavourable');
});

test('a favourable change never warns', () => {
    const night = assessNight(
        new Map<SampleType, Map<string, number>>([
            ['resting-heart-rate', series(55, 2, 50)],
            ['heart-rate-variability', series(50, 6, 75)]
        ]),
        TODAY
    );
    assert.equal(night?.level, 'normal');
});

test('missing nights are reported as a data gap', () => {
    const lastNight = addDays(TODAY, -3);
    const warning = buildEarlyWarning(
        new Map<SampleType, Map<string, number>>([
            ['resting-heart-rate', series(55, 2, 55, lastNight)],
            ['heart-rate-variability', series(50, 6, 50, lastNight)]
        ]),
        TODAY
    );
    assert.equal(warning.latest?.day, lastNight);
    assert.equal(warning.nightsWithoutData, 3);
    assert.equal(warning.isDataGap, true);
});
