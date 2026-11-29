import { Types } from 'mongoose';
import { z } from 'zod/v4';
import { DAY_TAGS, DayNote, DayTag } from '../../models/day-note.model';
import { HealthSample, SampleType } from '../../models/health-sample.model';
import { addDays, todayCalendarDay } from '../../utilities/calendar-date';
import { computeTagEffects, EFFECT_METRICS, TagEffect } from './tag-effects';

const EFFECT_WINDOW_DAYS = 180;
const DEFAULT_LIST_DAYS = 60;

export const dayNoteInputSchema = z.object({ tags: z.array(z.enum(DAY_TAGS)).max(DAY_TAGS.length) });

export interface DayNoteView {
    day: string;
    tags: DayTag[];
}

export const listNotes = async (userId: string, fromDay?: string): Promise<DayNoteView[]> => {
    const from = fromDay ?? addDays(todayCalendarDay(), -DEFAULT_LIST_DAYS);
    const notes = await DayNote.find({ userId, day: { $gte: from } }).sort({ day: -1 }).select('day tags').lean();
    return notes.map((note) => ({ day: note.day, tags: note.tags }));
};

export const saveNote = async (userId: string, day: string, tags: DayTag[]): Promise<DayNoteView> => {
    const uniqueTags = [...new Set(tags)];
    await DayNote.updateOne(
        { userId: new Types.ObjectId(userId), day },
        { $set: { tags: uniqueTags } },
        { upsert: true }
    );
    return { day, tags: uniqueTags };
};

export const getTagEffects = async (userId: string): Promise<TagEffect[]> => {
    const today = todayCalendarDay();
    const fromDay = addDays(today, -EFFECT_WINDOW_DAYS);
    const [notes, samples] = await Promise.all([
        DayNote.find({ userId, day: { $gte: fromDay } }).select('day tags').lean(),
        HealthSample.find({ userId, type: { $in: EFFECT_METRICS }, day: { $gte: fromDay } }).select('type day value').lean()
    ]);
    const tagsByDay = new Map(notes.map((note) => [note.day, note.tags]));
    const valuesByType = new Map<SampleType, Map<string, number>>();
    for (const sample of samples) {
        const values = valuesByType.get(sample.type) ?? new Map<string, number>();
        values.set(sample.day, sample.value);
        valuesByType.set(sample.type, values);
    }
    // Only evenings whose night is already over can be compared.
    const days = Array.from({ length: EFFECT_WINDOW_DAYS }, (_, index) => addDays(today, -(index + 1)));
    return computeTagEffects(tagsByDay, valuesByType, days, DAY_TAGS);
};
