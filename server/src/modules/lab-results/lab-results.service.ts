import { Types } from 'mongoose';
import { z } from 'zod/v4';
import { LAB_CODES, LabCode, LabResult, LabResultDocument } from '../../models/lab-result.model';
import { CALENDAR_DAY_PATTERN } from '../../utilities/calendar-date';

export const labResultInputSchema = z.object({
    takenOn: z.string().regex(CALENDAR_DAY_PATTERN),
    values: z
        .array(
            z.object({
                code: z.enum(LAB_CODES),
                name: z.string().min(1).max(80),
                value: z.number(),
                unit: z.string().max(20),
                reference: z.string().max(80).optional()
            })
        )
        .min(1)
        .max(80)
});

export type LabResultInput = z.infer<typeof labResultInputSchema>;

/** One report per day: entering the same day again replaces it. */
export const saveLabResult = async (userId: string, input: LabResultInput): Promise<LabResultDocument> => {
    const saved = await LabResult.findOneAndUpdate(
        { userId: new Types.ObjectId(userId), takenOn: input.takenOn },
        { $set: { values: input.values, source: 'manual' } },
        { upsert: true, new: true }
    );
    return saved!;
};

export const getLatestLabResult = (userId: string): Promise<LabResultDocument | null> =>
    LabResult.findOne({ userId }).sort({ takenOn: -1 });

export const valueOf = (result: { values: { code: LabCode; value: number }[] }, code: LabCode): number | null =>
    result.values.find((entry) => entry.code === code)?.value ?? null;
