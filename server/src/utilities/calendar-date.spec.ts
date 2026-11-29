import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, daysBetween, startOfCalendarDay, toCalendarDay } from './calendar-date';

const BERLIN = 'Europe/Berlin';

test('a Berlin day starts at 23:00 UTC in winter and 22:00 UTC in summer', () => {
    assert.equal(startOfCalendarDay('2026-11-29', BERLIN).toISOString(), '2026-11-28T23:00:00.000Z');
    assert.equal(startOfCalendarDay('2026-07-01', BERLIN).toISOString(), '2026-06-30T22:00:00.000Z');
});

test('DST switch days start at the offset valid at local midnight', () => {
    assert.equal(startOfCalendarDay('2026-03-29', BERLIN).toISOString(), '2026-03-28T23:00:00.000Z');
    assert.equal(startOfCalendarDay('2026-10-25', BERLIN).toISOString(), '2026-10-24T22:00:00.000Z');
});

test('an instant just before Berlin midnight belongs to the earlier day', () => {
    assert.equal(toCalendarDay(new Date('2026-11-28T22:59:00Z'), BERLIN), '2026-11-28');
    assert.equal(toCalendarDay(new Date('2026-11-28T23:00:00Z'), BERLIN), '2026-11-29');
});

test('day arithmetic', () => {
    assert.equal(addDays('2026-11-29', -14), '2026-11-15');
    assert.equal(daysBetween('2026-11-01', '2026-11-29'), 28);
});
