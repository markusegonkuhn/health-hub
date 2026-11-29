import { Types } from 'mongoose';
import { z } from 'zod/v4';
import { appConfig } from '../../config/app.config';
import { Invitation } from '../../models/invitation.model';
import { User } from '../../models/user.model';
import { AppError } from '../../utilities/app-error';

export const invitationInputSchema = z.object({ email: z.email().max(254) });

export interface InvitationView {
    id: string;
    email: string;
    createdAt: Date;
    acceptedAt: Date | null;
}

const assertInvitationsEnabled = (): void => {
    if (appConfig.registrationMode !== 'invite') {
        throw new AppError('invitations.disabled', 409);
    }
};

export const listInvitations = async (): Promise<InvitationView[]> => {
    const invitations = await Invitation.find().sort({ createdAt: -1 }).lean();
    return invitations.map((invitation) => ({
        id: String(invitation._id),
        email: invitation.email,
        createdAt: invitation.createdAt,
        acceptedAt: invitation.acceptedAt ?? null
    }));
};

export const createInvitation = async (adminId: string, email: string): Promise<void> => {
    assertInvitationsEnabled();
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
        throw new AppError('invitations.alreadyMember', 409);
    }
    if (await Invitation.exists({ email: normalizedEmail })) {
        throw new AppError('invitations.alreadyInvited', 409);
    }
    await Invitation.create({ email: normalizedEmail, invitedBy: adminId });
};

/** Withdraws an invitation; an account created from it stays. */
export const deleteInvitation = async (invitationId: string): Promise<void> => {
    if (!Types.ObjectId.isValid(invitationId)) {
        throw new AppError('invitations.notFound', 404);
    }
    const result = await Invitation.deleteOne({ _id: invitationId });
    if (result.deletedCount === 0) {
        throw new AppError('invitations.notFound', 404);
    }
};
