/** Calendar days as `YYYY-MM-DD` in the device's timezone (Europe/Berlin for the owner). */

const pad = (value: number): string => String(value).padStart(2, '0');

export const toCalendarDay = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const todayCalendarDay = (): string => toCalendarDay(new Date());

export const shiftCalendarDay = (day: string, offset: number): string => {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return toCalendarDay(date);
};

/** Noon of the day as epoch ms: a DST-safe x position for daily values. */
export const calendarDayToTime = (day: string): number => new Date(`${day}T12:00:00`).getTime();

export const startOfCalendarDay = (day: string): number => new Date(`${day}T00:00:00`).getTime();
