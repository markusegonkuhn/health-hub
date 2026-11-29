import { HealthSample } from '../../models/health-sample.model';
import { addDays, todayCalendarDay } from '../../utilities/calendar-date';
import { LoadTrend, loadTrend } from '../../utilities/training-load';
import { assessNight, loadNightSignals, meanUnfavourableZ, WarningLevel } from '../metrics/early-warning.service';

const ACUTE_DAYS = 7;
const CHRONIC_DAYS = 28;
const MAX_DAYS = 365;

export interface LoadDay {
    day: string;
    trimp: number;
    zoneMinutes: number[];
}

export interface RecoveryNight {
    /** The day before the night: training on this day, recovery measured in the night after. */
    day: string;
    meanUnfavourableZ: number;
    level: WarningLevel;
}

export interface LoadOverview {
    maxHeartRate: number | null;
    days: LoadDay[];
    nights: RecoveryNight[];
    acute: number | null;
    chronic: number | null;
    trend: LoadTrend | null;
}

const average = (values: number[]): number | null =>
    values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

export const getLoadOverview = async (userId: string, days: number): Promise<LoadOverview> => {
    const span = Math.min(Math.max(days, CHRONIC_DAYS), MAX_DAYS);
    const today = todayCalendarDay();
    const fromDay = addDays(today, -span);

    const samples = await HealthSample.find({ userId, type: 'training-load', day: { $gte: fromDay } })
        .sort({ day: 1 })
        .select('day value raw')
        .lean();
    const loadDays: LoadDay[] = samples.map((sample) => ({
        day: sample.day,
        trimp: sample.value,
        zoneMinutes: ((sample.raw as { zoneMinutes?: number[] } | undefined)?.zoneMinutes ?? []).slice()
    }));
    const maxHeartRate = (samples.at(-1)?.raw as { maxHeartRate?: number } | undefined)?.maxHeartRate ?? null;

    // Days without a value inside the window count as zero load only if the device recorded nothing that day.
    const loadOn = (day: string) => loadDays.find((entry) => entry.day === day)?.trimp;
    const windowMean = (length: number) =>
        average(
            Array.from({ length }, (_, index) => loadOn(addDays(today, -index))).filter(
                (value): value is number => value !== undefined
            )
        );
    const acute = windowMean(ACUTE_DAYS);
    const chronic = windowMean(CHRONIC_DAYS);

    const signals = await loadNightSignals(userId, fromDay);
    const nights: RecoveryNight[] = [];
    for (let offset = span; offset >= 0; offset -= 1) {
        const wakeDay = addDays(today, -offset);
        const night = assessNight(signals, wakeDay);
        if (night) {
            nights.push({ day: addDays(wakeDay, -1), meanUnfavourableZ: meanUnfavourableZ(night), level: night.level });
        }
    }

    return {
        maxHeartRate,
        days: loadDays,
        nights,
        acute,
        chronic,
        trend: acute !== null && chronic !== null ? loadTrend(acute, chronic) : null
    };
};
