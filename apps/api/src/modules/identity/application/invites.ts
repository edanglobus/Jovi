// Tech invites (F18, 8.6): an owner invites a phone or an email, and whoever holds the link joins,
// once, within 7 days. Channel email is sent here (B477); a text or WhatsApp message goes out
// from the owner's own phone.
import {
  type Business,
  err,
  type Invite,
  type InvitePreview,
  inviteLink,
  inviteWebLink,
  ok,
  type PendingInvite,
  type Result,
} from "@jovi/shared";
import { emailFailReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { VendorCallInTransaction } from "../../../platform/outside-transaction";
import { inviteEmail } from "./invite-email";
import type { CodeEmailSender, InviteContact, InvitesRepo, NewInviteRow } from "./ports";

export interface InviteDeps {
  invites: InvitesRepo;
  /** A new random link token. */
  newToken: () => string;
  /** What the database keeps instead of the token. */
  hashToken: (token: string) => string;
  /** The public web address (config): the join page is on it. Null (local): links open the app. */
  webAddress: string | null;
  email: CodeEmailSender;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** The token and link leave once, here. `emailSent` only for channel email. */
export interface MadeInvite {
  invite: Invite;
  token: string;
  link: string;
  emailSent?: boolean;
}

export type CreateInviteError = "already_member";
export type JoinInviteError = "invite_expired" | "invite_not_found";
export type ResendInviteError = "invite_used" | "already_member" | "not_found";
export type CancelInviteError = "invite_used" | "not_found";

/**
 * The answer for a saved invite, with its email sent when the call asked for channel email. The
 * send is in the request, never queued: the raw token is not stored anywhere. A failed send keeps
 * the invite, and the owner can send the link another way.
 */
async function madeInvite(
  deps: InviteDeps,
  saved: { invite: Invite; businessName: string },
  token: string,
  asked: InviteContact,
): Promise<MadeInvite> {
  const link = deps.webAddress === null ? inviteLink(token) : inviteWebLink(deps.webAddress, token);
  const made = { invite: saved.invite, token, link };
  if (asked.channel !== "email" || saved.invite.email === null) return made;
  try {
    await deps.email.send({
      to: saved.invite.email,
      ...inviteEmail({
        businessName: saved.businessName,
        invitedName: saved.invite.name,
        link,
        webAddress: deps.webAddress,
      }),
    });
    return { ...made, emailSent: true };
  } catch (error) {
    if (error instanceof VendorCallInTransaction) throw error;
    // The vendor error may hold the address: log and report its safe reason, never the error.
    const where = {
      businessId: saved.invite.businessId,
      inviteId: saved.invite.id,
      reason: emailFailReason(error),
    };
    deps.logger.error("invite_email_send_failed", where);
    deps.errorReporter.capture(new Error("invite_email_send_failed"), {
      alert: "invite_email_send_failed",
      ...where,
    });
    return { ...made, emailSent: false };
  }
}

export const createInvite =
  (deps: InviteDeps) =>
  async (userId: string, row: NewInviteRow): Promise<Result<MadeInvite, CreateInviteError>> => {
    const token = deps.newToken();
    const saved = await deps.invites.create(userId, row, deps.hashToken(token));
    if (saved.outcome === "already_member") return err("already_member");
    return ok(await madeInvite(deps, saved, token, row));
  };

export const joinInvite =
  ({ invites, hashToken }: Pick<InviteDeps, "invites" | "hashToken">) =>
  async (
    userId: string,
    token: string,
    ownPhone: string | null = null,
  ): Promise<Result<{ business: Business }, JoinInviteError>> => {
    const joined = await invites.join(userId, hashToken(token), ownPhone);
    if (joined.outcome === "joined") return ok({ business: joined.business });
    return err(joined.outcome === "expired" ? "invite_expired" : "invite_not_found");
  };

// Invitation screen (B38): before sign in, the token is the proof. One answer for every dead link.
export const previewInvite =
  ({ invites, hashToken }: Pick<InviteDeps, "invites" | "hashToken">) =>
  async (token: string): Promise<Result<{ invite: InvitePreview }, "invite_not_found">> => {
    const invite = await invites.preview(hashToken(token));
    return invite ? ok({ invite }) : err("invite_not_found");
  };

// Team list (B114): the old link can't be sent again (only its hash is kept), so resend makes a
// new invite with a new token and replaces the old one.
export const listInvites =
  ({ invites }: Pick<InviteDeps, "invites">) =>
  async (userId: string, businessId: string): Promise<{ invites: PendingInvite[] }> => ({
    invites: await invites.listPending(userId, businessId),
  });

export const resendInvite =
  (deps: InviteDeps) =>
  async (
    userId: string,
    businessId: string,
    inviteId: string,
    contact: InviteContact,
  ): Promise<Result<MadeInvite, ResendInviteError>> => {
    const token = deps.newToken();
    const hash = deps.hashToken(token);
    const saved = await deps.invites.resend(userId, businessId, inviteId, contact, hash);
    if (saved.outcome === "resent") return ok(await madeInvite(deps, saved, token, contact));
    return err(saved.outcome === "used" ? "invite_used" : saved.outcome);
  };

export const cancelInvite =
  ({ invites }: Pick<InviteDeps, "invites">) =>
  async (
    userId: string,
    businessId: string,
    inviteId: string,
  ): Promise<Result<undefined, CancelInviteError>> => {
    const answer = await invites.cancel(userId, businessId, inviteId);
    if (answer.outcome === "canceled") return ok(undefined);
    return err(answer.outcome === "used" ? "invite_used" : "not_found");
  };
