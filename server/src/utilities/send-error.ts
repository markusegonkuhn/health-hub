import { Response } from 'express';
import { AppError } from './app-error';
import { logger } from './logger';

const UNEXPECTED_ERROR_KEY = 'error.unexpected';

/** The single answer to a failed request: `{ errorKey }`, translated by the PWA. */
export const sendError = (res: Response, error: unknown, context: string): void => {
    if (error instanceof AppError) {
        res.status(error.statusCode).json({ errorKey: error.messageKey });
        return;
    }
    // Anything that is not an AppError was not meant to be read by a user.
    logger.error(context, error);
    res.status(500).json({ errorKey: UNEXPECTED_ERROR_KEY });
};

export const sendErrorKey = (res: Response, statusCode: number, messageKey: string): void => {
    res.status(statusCode).json({ errorKey: messageKey });
};
