import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupByDay, splitIntoRanges } from './raw-archive.service';
import { startOfCalendarDay } from '../../../utilities/calendar-date';
import { ARCHIVE_SOURCES, buildListFilter } from './raw-archive.sources';

const source = (key: string) => ARCHIVE_SOURCES.find((candidate) => candidate.key === key)!;

test('ranges respect the per-request limit and cover the whole span', () => {
    assert.deepEqual(splitIntoRanges('2026-11-01', '2026-11-30', 14), [
        { fromDay: '2026-11-01', toDayExclusive: '2026-11-15' },
        { fromDay: '2026-11-15', toDayExclusive: '2026-11-29' },
        { fromDay: '2026-11-29', toDayExclusive: '2026-11-30' }
    ]);
});

test('minute rollups are grouped into Berlin days, outside points are skipped', () => {
    const byDay = groupByDay(
        [{ startTime: '2026-11-28T22:59:00Z' }, { startTime: '2026-11-28T23:00:00Z' }, { startTime: '2026-11-30T10:00:00Z' }],
        source('heart-rate-1min').dayOf,
        { fromDay: '2026-11-28', toDayExclusive: '2026-11-30' }
    );
    assert.equal(byDay.get('2026-11-28')?.length, 1);
    assert.equal(byDay.get('2026-11-29')?.length, 1);
    assert.equal(byDay.has('2026-11-30'), false);
});

test('a night belongs to the day it ends on, using the recorded UTC offset', () => {
    const day = source('sleep').dayOf({
        sleep: { interval: { endTime: '2026-11-25T23:30:00Z', endUtcOffset: '3600s' } }
    });
    assert.equal(day, '2026-11-26');
});

test('samples prefer the civil date Google sends', () => {
    const day = source('oxygen-saturation').dayOf({
        oxygenSaturation: { sampleTime: { physicalTime: '2026-11-28T23:21:03Z', civilTime: { date: { year: 2026, month: 11, day: 29 } } } }
    });
    assert.equal(day, '2026-11-29');
});

test('filters use snake_case fields and half-open ranges', () => {
    assert.equal(
        buildListFilter(source('sleep'), '2026-11-01', '2026-11-02'),
        'sleep.interval.civil_end_time >= "2026-11-01T00:00:00" AND sleep.interval.civil_end_time < "2026-11-02T00:00:00"'
    );
    assert.equal(
        buildListFilter(source('daily-resting-heart-rate'), '2026-11-01', '2026-11-02'),
        'daily_resting_heart_rate.date >= "2026-11-01" AND daily_resting_heart_rate.date < "2026-11-02"'
    );
});

test('a 90-day rollup range across the October DST change is longer than 90 days', () => {
    // Why rollups request one day less than Google's limit.
    const hours = (startOfCalendarDay('2026-11-19').getTime() - startOfCalendarDay('2026-08-21').getTime()) / 3_600_000;
    assert.equal(hours, 90 * 24 + 1);
});
