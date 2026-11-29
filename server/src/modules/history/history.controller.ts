import { Response } from 'express';
import { CALENDAR_DAY_PATTERN } from '../../utilities/calendar-date';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest, currentUserId } from '../auth/auth.middleware';
import { getDay, getTrends, getWorkout, listWorkouts } from './history.service';

const DEFAULT_TREND_DAYS = 90;
const WORKOUT_ID_PATTERN = /^[0-9A-Za-z_-]{1,64}$/;

export const getHistoryTrends = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const days = Number(req.query.days) || DEFAULT_TREND_DAYS;
    try {
        res.json({ metrics: await getTrends(currentUserId(req), days) });
    } catch (error) {
        sendError(res, error, 'History trends failed');
    }
};

export const getHistoryDay = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const day = String(req.params.day);
    if (!CALENDAR_DAY_PATTERN.test(day)) {
        sendErrorKey(res, 400, 'history.invalidDay');
        return;
    }
    try {
        res.json(await getDay(currentUserId(req), day));
    } catch (error) {
        sendError(res, error, 'History day failed');
    }
};

export const listHistoryWorkouts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        res.json({ workouts: await listWorkouts(currentUserId(req), Number(req.query.limit) || undefined) });
    } catch (error) {
        sendError(res, error, 'Listing workouts failed');
    }
};

export const getHistoryWorkout = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const id = String(req.params.workoutId);
    if (!WORKOUT_ID_PATTERN.test(id)) {
        sendErrorKey(res, 404, 'history.workoutNotFound');
        return;
    }
    try {
        res.json({ workout: await getWorkout(currentUserId(req), id) });
    } catch (error) {
        sendError(res, error, 'Loading workout failed');
    }
};
