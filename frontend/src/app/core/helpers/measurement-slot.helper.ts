import { MeasurementSlot } from '../models/api.models';

/** Same boundaries as the server (`slotForTime`): before noon morning, from 16:00 evening. */
const MORNING_ENDS_AT_HOUR = 12;
const EVENING_STARTS_AT_HOUR = 16;

export const currentMeasurementSlot = (now: Date = new Date()): MeasurementSlot => {
  const hour = now.getHours();
  if (hour < MORNING_ENDS_AT_HOUR) {
    return 'morning';
  }
  return hour >= EVENING_STARTS_AT_HOUR ? 'evening' : 'other';
};

/** ESH: two readings per slot, one to two minutes apart. */
export const READINGS_PER_SLOT = 2;
