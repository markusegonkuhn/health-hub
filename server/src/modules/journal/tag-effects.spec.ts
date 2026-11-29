import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DayTag } from '../../models/day-note.model';
import { SampleType } from '../../models/health-sample.model';
import { addDays } from '../../utilities/calendar-date';
import { computeTagEffects } from './tag-effects';

const days = Array.from({ length: 20 }, (_, index) => addDays('2026-11-01', index));

test('the night after a tagged day is compared with all other nights', () => {
    const alcoholDays = new Set([days[2], days[7], days[12]]);
    const tagsByDay = new Map<string, DayTag[]>([...alcoholDays].map((day) => [day, ['alcohol']]));
    // HRV: 30 ms after alcohol, 50 ms otherwise
    const hrv = new Map(days.map((day) => [addDays(day, 1), alcoholDays.has(day) ? 30 : 50]));
    const [effect] = computeTagEffects(tagsByDay, new Map<SampleType, Map<string, number>>([['heart-rate-variability', hrv]]), days, ['alcohol']);
    assert.equal(effect.taggedDays, 3);
    assert.equal(effect.hasEnoughData, true);
    assert.equal(effect.effects[0].difference, -20);
    assert.equal(effect.effects[0].relativePercent, -40);
});

test('too few tagged nights show no effect', () => {
    const tagsByDay = new Map<string, DayTag[]>([[days[2], ['sauna']]]);
    const hrv = new Map(days.map((day) => [addDays(day, 1), 50]));
    const [effect] = computeTagEffects(tagsByDay, new Map<SampleType, Map<string, number>>([['heart-rate-variability', hrv]]), days, ['sauna']);
    assert.equal(effect.hasEnoughData, false);
});
