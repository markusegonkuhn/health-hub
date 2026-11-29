import { Response } from 'express';
import { CALENDAR_DAY_PATTERN } from '../../utilities/calendar-date';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { dayNoteInputSchema, getTagEffects, listNotes, saveNote } from './journal.service';

export const listDayNotes = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const from = typeof req.query.from === 'string' && CALENDAR_DAY_PATTERN.test(req.query.from) ? req.query.from : undefined;
    try {
        res.json({ notes: await listNotes(currentUserId(req), from) });
    } catch (error) {
        sendError(res, error, 'Listing day notes failed');
    }
};

export const saveDayNote = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const day = String(req.params.day);
    const parsed = dayNoteInputSchema.safeParse(req.body);
    if (!CALENDAR_DAY_PATTERN.test(day) || !parsed.success) {
        sendErrorKey(res, 400, 'journal.invalidNote');
        return;
    }
    try {
        res.json({ note: await saveNote(currentUserId(req), day, parsed.data.tags) });
    } catch (error) {
        sendError(res, error, 'Saving day note failed');
    }
};

export const getDayTagEffects = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ effects: await getTagEffects(currentUserId(req)) });
    } catch (error) {
        sendError(res, error, 'Tag effects failed');
    }
};
