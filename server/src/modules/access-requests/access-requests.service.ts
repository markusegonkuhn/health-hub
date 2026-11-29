import { Types } from 'mongoose';
import { z } from 'zod/v4';
import { appConfig } from '../../config/app.config';
import { AccessRequest } from '../../models/access-request.model';
import { Invitation } from '../../models/invitation.model';
import { User } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';
import { createInvitation } from '../invitations/invitations.service';

/** Unanswered requests are personal data without a purpose after this long. */
export const OPEN_REQUEST_LIFETIME_DAYS = 90;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export const accessRequestInputSchema = z.object({
    email: z.email().max(254),
    message: z.string().trim().max(500).optional(),
    /** Honeypot: a hidden field people never fill in. */
    website: z.string().max(200).optional()
});

export type AccessRequestInput = z.infer<typeof accessRequestInputSchema>;

export interface AccessRequestView {
    id: string;
    email: string;
    message: string | null;
    createdAt: Date;
}

export const acceptsAccessRequests = (): boolean => appConfig.registrationMode === 'invite';

/**
 * Stores a request from the landing page. Known addresses get the same answer
 * as new ones, so the form never reveals who already has an account.
 */
export const submitAccessRequest = async (input: AccessRequestInput): Promise<void> => {
    if (!acceptsAccessRequests()) {
        throw new AppError('accessRequests.closed', 409);
    }
    if (input.website) {
        return;
    }
    const email = input.email.trim().toLowerCase();
    const isKnown =
        (await User.exists({ email })) || (await Invitation.exists({ email })) || (await AccessRequest.exists({ email }));
    if (isKnown) {
        return;
    }
    await AccessRequest.create({ email, message: input.message || undefined });
};

export const listAccessRequests = async (): Promise<AccessRequestView[]> => {
    const requests = await AccessRequest.find().sort({ createdAt: 1 }).lean();
    return requests.map((request) => ({
        id: String(request._id),
        email: request.email,
        message: request.message ?? null,
        createdAt: request.createdAt
    }));
};

const findRequest = async (requestId: string) => {
    const request = Types.ObjectId.isValid(requestId) ? await AccessRequest.findById(requestId) : null;
    if (!request) {
        throw new AppError('accessRequests.notFound', 404);
    }
    return request;
};

/** Turns the request into an invitation; the request itself is no longer needed. */
export const inviteFromRequest = async (adminId: string, requestId: string): Promise<void> => {
    const request = await findRequest(requestId);
    await createInvitation(adminId, request.email);
    await request.deleteOne();
};

/** Declining keeps nothing: the request is deleted. */
export const declineRequest = async (requestId: string): Promise<void> => {
    await (await findRequest(requestId)).deleteOne();
};

export const removeExpiredRequests = async (): Promise<number> => {
    const cutoff = new Date(Date.now() - OPEN_REQUEST_LIFETIME_DAYS * MILLISECONDS_PER_DAY);
    const result = await AccessRequest.deleteMany({ createdAt: { $lt: cutoff } });
    return result.deletedCount;
};
