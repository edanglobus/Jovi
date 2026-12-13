// Tech invites (F18, 8.6): an owner invites a phone, and only that phone joins, within 7 days.
import { type Business, err, type Invite, ok, type Result } from "@jovi/shared";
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
