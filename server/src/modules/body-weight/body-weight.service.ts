import { Types } from 'mongoose';
import { z } from 'zod/v4';
import { HealthSample } from '../../models/health-sample.model';
import { AppError } from '../../utilities/app-error';
import { CALENDAR_DAY_PATTERN, todayCalendarDay } from '../../utilities/calendar-date';

const WEIGHT_UNIT = 'kg';
const WEIGHT_DECIMALS = 10;

export const weightInputSchema = z.object({
    weightKg: z.number().min(30).max(250),
    day: z.string().regex(CALENDAR_DAY_PATTERN).optional()
});

export type WeightInput = z.infer<typeof weightInputSchema>;

/** One value per day: a second weighing on the same day replaces the first. */
export const saveWeight = async (userId: string, input: WeightInput): Promise<{ day: string; weightKg: number }> => {
    const day = input.day ?? todayCalendarDay();
    if (day > todayCalendarDay()) {
        throw new AppError('bodyWeight.futureDay');
    }
    const weightKg = Math.round(input.weightKg * WEIGHT_DECIMALS) / WEIGHT_DECIMALS;
    await HealthSample.updateOne(
        { userId: new Types.ObjectId(userId), source: 'manual', type: 'body-weight', day },
        { $set: { value: weightKg, unit: WEIGHT_UNIT } },
        { upsert: true }
    );
    return { day, weightKg };
};
