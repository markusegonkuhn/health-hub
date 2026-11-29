import { addDays, minutesOfDayInTimezone, todayCalendarDay } from '../../utilities/calendar-date';
import { standardDeviation } from '../../utilities/baseline';
import { readPath } from '../google-health/archive/raw-archive.sources';
import { readArchivedPoints } from '../google-health/archive/raw-archive.service';
import { pickMainSleep } from '../history/history.service';

const MINUTES_PER_DAY = 24 * 60;
/** Onsets before noon belong to the evening before: 00:51 counts as 24:51, so 23:30 and 00:30 are one hour apart. */
const NOON_MINUTES = 12 * 60;
/** Naps and nights the watch was barely worn say nothing about the bedtime. */
const MIN_NIGHT_MINUTES = 3 * 60;

export interface SleepOnset {
    day: string;
    minutes: number;
}

export const onsetOnEveningScale = (minutesOfDay: number): number =>
    minutesOfDay < NOON_MINUTES ? minutesOfDay + MINUTES_PER_DAY : minutesOfDay;

/** Bedtime (sleep onset) of each main night since `fromDay`, on the evening scale. */
export const loadSleepOnsets = async (userId: string, fromDay: string): Promise<SleepOnset[]> => {
    const buckets = await readArchivedPoints(userId, 'sleep', fromDay);
    return buckets.flatMap((bucket) => {
        const night = pickMainSleep(bucket.points);
        const start = readPath(night, 'sleep.interval.startTime');
        const asleep = Number(readPath(night, 'sleep.summary.minutesAsleep'));
        if (typeof start !== 'string' || !(asleep >= MIN_NIGHT_MINUTES)) {
            return [];
        }
        return [{ day: bucket.day, minutes: onsetOnEveningScale(minutesOfDayInTimezone(new Date(start))) }];
    });
};

/** Standard deviation of bedtime in minutes over the nights in [fromDay, toDay]; null for too few nights. */
export const bedtimeVariability = (onsets: SleepOnset[], fromDay: string, toDay: string, minimumNights: number): number | null => {
    const inWindow = onsets.filter((onset) => onset.day >= fromDay && onset.day <= toDay).map((onset) => onset.minutes);
    return inWindow.length >= minimumNights ? standardDeviation(inWindow) : null;
};

export const lastNightsWindow = (nights: number): { from: string; to: string } => {
    const today = todayCalendarDay();
    return { from: addDays(today, -(nights - 1)), to: today };
};
