import { DayTag } from '../../models/day-note.model';
import { SampleType } from '../../models/health-sample.model';
import { addDays } from '../../utilities/calendar-date';

/**
 * Compares the night after tagged days with all other nights (n-of-1).
 * A tag needs a handful of examples on both sides; below that a difference is
 * indistinguishable from night-to-night noise and is not shown.
 */
export const EFFECT_METRICS: SampleType[] = ['heart-rate-variability', 'resting-heart-rate', 'sleep-duration'];
export const MIN_TAGGED_NIGHTS = 3;
export const MIN_OTHER_NIGHTS = 7;
const PERCENT = 100;

export interface MetricEffect {
    type: SampleType;
    taggedMean: number;
    otherMean: number;
    /** taggedMean − otherMean, in the metric's unit. */
    difference: number;
    /** Relative difference in percent (used for HRV). */
    relativePercent: number;
    taggedNights: number;
    otherNights: number;
}

export interface TagEffect {
    tag: DayTag;
    taggedDays: number;
    hasEnoughData: boolean;
    effects: MetricEffect[];
}

const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * @param tagsByDay tags per calendar day
 * @param valuesByType night metrics keyed by the day the night ends (wake-up day)
 * @param days the days considered (evenings)
 */
export const computeTagEffects = (
    tagsByDay: Map<string, DayTag[]>,
    valuesByType: Map<SampleType, Map<string, number>>,
    days: string[],
    tags: readonly DayTag[]
): TagEffect[] =>
    tags.map((tag) => {
        const taggedDays = days.filter((day) => tagsByDay.get(day)?.includes(tag));
        const effects: MetricEffect[] = [];
        for (const type of EFFECT_METRICS) {
            const values = valuesByType.get(type) ?? new Map<string, number>();
            const nightAfter = (day: string) => values.get(addDays(day, 1));
            const tagged = taggedDays.map(nightAfter).filter((value): value is number => value !== undefined);
            const other = days
                .filter((day) => !tagsByDay.get(day)?.includes(tag))
                .map(nightAfter)
                .filter((value): value is number => value !== undefined);
            if (tagged.length < MIN_TAGGED_NIGHTS || other.length < MIN_OTHER_NIGHTS) {
                continue;
            }
            const taggedMean = mean(tagged);
            const otherMean = mean(other);
            effects.push({
                type,
                taggedMean,
                otherMean,
                difference: taggedMean - otherMean,
                relativePercent: ((taggedMean - otherMean) / otherMean) * PERCENT,
                taggedNights: tagged.length,
                otherNights: other.length
            });
        }
        return { tag, taggedDays: taggedDays.length, hasEnoughData: effects.length > 0, effects };
    });
