import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware';
import { getHistoryDay, getHistoryTrends, getHistoryWorkout, listHistoryWorkouts } from './history.controller';

export const historyRouter = Router();

historyRouter.use(requireAuth);
historyRouter.get('/trends', getHistoryTrends);
historyRouter.get('/days/:day', getHistoryDay);
historyRouter.get('/workouts', listHistoryWorkouts);
historyRouter.get('/workouts/:workoutId', getHistoryWorkout);
