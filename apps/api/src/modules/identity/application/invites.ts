// Tech invites (F18, 8.6): an owner invites a phone, and only that phone joins, within 7 days.
import {
  type Business,
  err,
  type Invite,
  type InvitePreview,
  ok,
  type PendingInvite,
  type Result,
} from "@jovi/shared";
import type { InvitesRepo, NewInviteRow } from "./ports";

export interface InviteDeps {
  invites: InvitesRepo;
  /** A new random link token. */
  newToken: () => string;
  /** What the database keeps instead of the token. */
  hashToken: (token: string) => string;
}

export type CreateInviteError = "already_member";
export type JoinInviteError = "invite_expired" | "invite_not_found";
export type ResendInviteError = "invite_used" | "already_member" | "not_found";
export type CancelInviteError = "invite_used" | "not_found";

export const createInvite =
  ({ invites, newToken, hashToken }: InviteDeps) =>
  async (
    userId: string,
    row: NewInviteRow,
  ): Promise<Result<{ invite: Invite; token: string }, CreateInviteError>> => {
    const token = newToken();
    const saved = await invites.create(userId, row, hashToken(token));
    if (saved.outcome === "already_member") return err("already_member");
    return ok({ invite: saved.invite, token });
  };

export const joinInvite =
  ({ invites, hashToken }: InviteDeps) =>
  async (
    userId: string,
    token: string,
  ): Promise<Result<{ business: Business }, JoinInviteError>> => {
    const joined = await invites.join(userId, hashToken(token));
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
  ({ invites, newToken, hashToken }: InviteDeps) =>
  async (
    userId: string,
    businessId: string,
    inviteId: string,
  ): Promise<Result<{ invite: Invite; token: string }, ResendInviteError>> => {
    const token = newToken();
    const saved = await invites.resend(userId, businessId, inviteId, hashToken(token));
    if (saved.outcome === "resent") return ok({ invite: saved.invite, token });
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
