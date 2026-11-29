import { appConfig } from '../config/app.config';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Calendar days are `YYYY-MM-DD` strings in the app's timezone. Computing with
 * `Date` objects instead shifts readings taken around midnight to the wrong day.
 */
export const toCalendarDay = (moment: Date, timezone: string = appConfig.timezone): string =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(moment);

export const hourInTimezone = (moment: Date, timezone: string = appConfig.timezone): number =>
    Number(
        new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(
            moment
        )
    );

const MINUTES_PER_HOUR = 60;

/** Minutes since local midnight in the app's timezone, e.g. 00:51 → 51. */
export const minutesOfDayInTimezone = (moment: Date, timezone: string = appConfig.timezone): number => {
    const [hours, minutes] = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    })
        .format(moment)
        .split(':')
        .map(Number);
    return hours * MINUTES_PER_HOUR + minutes;
};

/** Pure string arithmetic on `YYYY-MM-DD`, at noon UTC so DST never matters. */
export const addDays = (day: string, offset: number): string => {
    const noon = new Date(`${day}T12:00:00Z`);
    return new Date(noon.getTime() + offset * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);
};

export const todayCalendarDay = (): string => toCalendarDay(new Date());

/** Minutes the timezone is ahead of UTC at the given instant (Berlin: 60 or 120). */
const timezoneOffsetMinutes = (instant: Date, timezone: string): number => {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            hourCycle: 'h23',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        })
            .formatToParts(instant)
            .map((part) => [part.type, part.value])
    );
    const asIfUtc = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second)
    );
    return Math.round((asIfUtc - instant.getTime()) / 60_000);
};

/** The UTC instant at which the calendar day starts in the app's timezone, DST included. */
export const startOfCalendarDay = (day: string, timezone: string = appConfig.timezone): Date => {
    const utcMidnight = new Date(`${day}T00:00:00Z`);
    const firstGuess = new Date(utcMidnight.getTime() - timezoneOffsetMinutes(utcMidnight, timezone) * 60_000);
    // Re-evaluate at the guess: on a DST switch day the offset at local midnight differs.
    return new Date(utcMidnight.getTime() - timezoneOffsetMinutes(firstGuess, timezone) * 60_000);
};

/** Whole days from `fromDay` (inclusive) to `toDay` (exclusive). */
export const daysBetween = (fromDay: string, toDay: string): number =>
    Math.round((new Date(`${toDay}T12:00:00Z`).getTime() - new Date(`${fromDay}T12:00:00Z`).getTime()) / MILLISECONDS_PER_DAY);

export const CALENDAR_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
