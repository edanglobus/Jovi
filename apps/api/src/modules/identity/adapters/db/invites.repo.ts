// Postgres side of InvitesRepo: identity.create_invite and identity.join_invite
// (migration 20261213200500, no phone match since B38); preview_invite (B38); pending_invites, resend_invite, cancel_invite (20261215074000). Hashes go as hex text and decode in SQL, so no driver bytea mapping.
import type { Invite, InvitePreview, PendingInvite } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  CancelInviteOutcome,
  CreateInviteOutcome,
  InvitesRepo,
  JoinInviteOutcome,
  ResendInviteOutcome,
} from "../../application/ports";
import { businessRow } from "./businesses.repo";

const inviteRow = z
  .object({
    id: z.string(),
    business_id: z.string(),
    phone: z.string(),
    name: z.string(),
    tech_percent: z.int(),
    expires_at: z.string(),
  })
  .transform(
    (i): Invite => ({
      id: i.id,
      businessId: i.business_id,
      phone: i.phone,
      name: i.name,
      techPercent: i.tech_percent,
      // Postgres writes "+00:00" and microseconds; the contract speaks ISO UTC with "Z".
      expiresAt: new Date(i.expires_at).toISOString(),
    }),
  );

const createAnswer: z.ZodType<CreateInviteOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("created"), invite: inviteRow }),
  z.object({ outcome: z.literal("already_member") }),
]);

const joinAnswer: z.ZodType<JoinInviteOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("joined"), business: businessRow }),
  z.object({ outcome: z.enum(["expired", "not_found"]) }),
]);

// Only the two names leave this file, whatever else the row holds (#539).
const previewAnswer = z
  .object({ business_name: z.string(), invited_name: z.string() })
  .transform((p): InvitePreview => ({ businessName: p.business_name, invitedName: p.invited_name }))
  .nullable();

const pendingRow = z
  .object({
    id: z.string(),
    name: z.string(),
    phone: z.string(),
    tech_percent: z.int(),
    sent_at: z.string(),
    expires_at: z.string(),
    expired: z.boolean(),
  })
  .transform(
    (i): PendingInvite => ({
      id: i.id,
      name: i.name,
      phone: i.phone,
      techPercent: i.tech_percent,
      sentAt: new Date(i.sent_at).toISOString(),
      expiresAt: new Date(i.expires_at).toISOString(),
      expired: i.expired,
    }),
  );

const pendingAnswer = z.array(pendingRow);

const resendAnswer: z.ZodType<ResendInviteOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("resent"), invite: inviteRow }),
  z.object({ outcome: z.enum(["used", "already_member", "not_found"]) }),
]);

const cancelAnswer: z.ZodType<CancelInviteOutcome> = z.object({
  outcome: z.enum(["canceled", "used", "not_found"]),
});

export function createInvitesRepo(db: Db): InvitesRepo {
  return {
    create: (userId, invite, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.create_invite($1, $2, $3, $4::smallint, decode($5, 'hex')) as answer",
          [invite.businessId, invite.phone, invite.name, invite.techPercent ?? null, tokenHash],
        );
        return createAnswer.parse(row?.answer);
      }),
    join: (userId, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.join_invite(decode($1, 'hex')) as answer",
          [tokenHash],
        );
        return joinAnswer.parse(row?.answer);
      }),
    // Before sign in there is no caller: the definer function answers live invites only.
    preview: (tokenHash) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.preview_invite(decode($1, 'hex')) as answer",
          [tokenHash],
        );
        return previewAnswer.parse(row?.answer ?? null);
      }),
    listPending: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.pending_invites($1) as answer",
          [businessId],
        );
        return pendingAnswer.parse(row?.answer);
      }),
    resend: (userId, businessId, inviteId, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.resend_invite($1, $2, decode($3, 'hex')) as answer",
          [businessId, inviteId, tokenHash],
        );
        return resendAnswer.parse(row?.answer);
      }),
    cancel: (userId, businessId, inviteId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.cancel_invite($1, $2) as answer",
          [businessId, inviteId],
        );
        return cancelAnswer.parse(row?.answer);
      }),
  };
}
