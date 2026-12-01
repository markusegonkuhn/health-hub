import { Request, Response } from 'express';
import { appConfig } from '../../config/app.config';
import { logger } from '../../utilities/logger';
import { sendError, sendErrorKey } from '../../utilities/send-error';
import { AuthenticatedRequest } from '../auth/auth.middleware';
import {
    acceptConsent,
    consentInputSchema,
    profileInputSchema,
    toAccountProfile,
    updateProfile,
    writeAccountExport
} from './account.service';
import { acceptsAccessRequests } from '../access-requests/access-requests.service';
import { deleteAccount } from './account-deletion.service';
import { CURRENT_CONSENT_VERSION } from './consent';

/** Public: what the login and consent pages need to know about this instance. */
export const getInstanceInfo = (_req: Request, res: Response): void => {
    res.json({
        registrationMode: appConfig.registrationMode,
        consentVersion: CURRENT_CONSENT_VERSION,
        acceptsAccessRequests: acceptsAccessRequests(),
        repositoryUrl: appConfig.repositoryUrl,
        imprintUrl: appConfig.legal.imprintUrl || null,
        privacyUrl: appConfig.legal.privacyUrl || null
    });
};

export const getAccount = (req: AuthenticatedRequest, res: Response): void => {
    res.json({ account: toAccountProfile(req.currentUser!) });
};

export const patchAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsed = profileInputSchema.safeParse(req.body);
    if (!parsed.success) {
        sendErrorKey(res, 400, 'account.invalidBirthYear');
        return;
    }
    try {
        res.json({ account: await updateProfile(req.currentUser!, parsed.data.birthYear) });
    } catch (error) {
        sendError(res, error, 'Updating profile failed');
    }
};

export const postConsent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parsed = consentInputSchema.safeParse(req.body);
    if (!parsed.success) {
        sendErrorKey(res, 400, 'account.consentOutdated');
        return;
    }
    try {
        res.json({ account: await acceptConsent(req.currentUser!, parsed.data.version) });
    } catch (error) {
        sendError(res, error, 'Accepting consent failed');
    }
};

export const downloadExport = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const fileName = `health-hub-export-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    try {
        await writeAccountExport(req.currentUser!, (chunk) => res.write(chunk));
        res.end();
    } catch (error) {
        if (!res.headersSent) {
            sendError(res, error, 'Export failed');
            return;
        }
        // Mid-stream: cutting it leaves an invalid file instead of an incomplete one that looks whole.
        logger.error('Export failed', (error as Error).message);
        res.destroy();
    }
};

export const removeAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
        await deleteAccount(req.currentUser!);
        res.status(204).end();
    } catch (error) {
        sendError(res, error, 'Deleting account failed');
    }
};
