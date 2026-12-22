// Postgres side of InvitesRepo: identity.create_invite, resend_invite, pending_invites and
// preview_invite (20261223200000, B477), join_invite (B356) and cancel_invite. Hashes go as hex text and decode in SQL, so no driver bytea mapping.
import { INVITE_CHANNELS, type Invite, type InvitePreview, type PendingInvite } from "@jovi/shared";
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";
import { rateLimited } from "../../../../platform/errors";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import type {
  CancelInviteOutcome,
  CreateInviteOutcome,
  InviteContact,
  InvitesRepo,
  JoinInviteOutcome,
  ResendInviteOutcome,
} from "../../application/ports";
import { businessRow } from "./businesses.repo";

const contact = {
  phone: z.string().nullable(),
  email: z.string().nullable(),
  channel: z.enum(INVITE_CHANNELS).nullable(),
};

const inviteRow = z
  .object({
    id: z.string(),
    business_id: z.string(),
    ...contact,
    name: z.string(),
    tech_percent: z.int(),
    expires_at: z.string(),
  })
  .transform(
    (i): Invite => ({
      id: i.id,
      businessId: i.business_id,
      phone: i.phone,
      email: i.email,
      channel: i.channel,
      name: i.name,
      techPercent: i.tech_percent,
      // Postgres writes "+00:00" and microseconds; the contract speaks ISO UTC with "Z".
      expiresAt: new Date(i.expires_at).toISOString(),
    }),
  );

/** The new invite and, for the email, its business's name. */
const made = { invite: inviteRow, business_name: z.string() };

const createAnswer: z.ZodType<CreateInviteOutcome> = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("created"), ...made })
    .transform((a) => ({ outcome: a.outcome, invite: a.invite, businessName: a.business_name })),
  z.object({ outcome: z.literal("already_member") }),
]);

const joinAnswer: z.ZodType<JoinInviteOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("joined"), business: businessRow }),
  z.object({ outcome: z.enum(["expired", "not_found"]) }),
]);

// Only the two names and the end leave this file, whatever else the row holds (#539).
const previewAnswer = z
  .object({ business_name: z.string(), invited_name: z.string(), expires_at: z.string() })
  .transform(
    (p): InvitePreview => ({
      businessName: p.business_name,
      invitedName: p.invited_name,
      expiresAt: new Date(p.expires_at).toISOString(),
    }),
  )
  .nullable();

const pendingRow = z
  .object({
    id: z.string(),
    name: z.string(),
    ...contact,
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
      email: i.email,
      channel: i.channel,
      techPercent: i.tech_percent,
      sentAt: new Date(i.sent_at).toISOString(),
      expiresAt: new Date(i.expires_at).toISOString(),
      expired: i.expired,
    }),
  );

const pendingAnswer = z.array(pendingRow);

const resendAnswer: z.ZodType<ResendInviteOutcome> = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("resent"), ...made })
    .transform((a) => ({ outcome: a.outcome, invite: a.invite, businessName: a.business_name })),
  z.object({ outcome: z.enum(["used", "already_member", "not_found"]) }),
]);

const cancelAnswer: z.ZodType<CancelInviteOutcome> = z.object({
  outcome: z.enum(["canceled", "used", "not_found"]),
});

const contactParams = (to: InviteContact) => [
  to.channel ?? null,
  to.phone ?? null,
  to.email ?? null,
];

// Invite emails go out in our name to an address the owner types, so a business can't use us to
// spam (B477). Per address over all businesses. The cap over all businesses together is B467.
const EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
const EMAILS_PER_BUSINESS = 20;
const EMAILS_PER_ADDRESS = 3;

export function createInvitesRepo(db: Db, rateLimits: RateLimits): InvitesRepo {
  /**
   * Counts the email of an invite just saved. In its transaction and last, so a refused call
   * counts nothing, and a 429 undoes the invite and leaves the old one.
   */
  const countEmail = async (query: Query, businessId: string, to: InviteContact) => {
    if (to.channel !== "email" || to.email === undefined) return;
    const windowMs = EMAIL_WINDOW_MS;
    const full = await rateLimits.take(
      [
        {
          name: "invite_email_per_business",
          key: businessId,
          limit: EMAILS_PER_BUSINESS,
          windowMs,
        },
        { name: "invite_email_per_address", key: to.email, limit: EMAILS_PER_ADDRESS, windowMs },
      ],
      query,
    );
    if (full) throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
  };

  return {
    create: (userId, invite, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.create_invite($1, $2, $3, $4, $5, $6::smallint, decode($7, 'hex')) as answer",
          [
            invite.businessId,
            ...contactParams(invite),
            invite.name,
            invite.techPercent ?? null,
            tokenHash,
          ],
        );
        const saved = createAnswer.parse(row?.answer);
        if (saved.outcome === "created") await countEmail(query, invite.businessId, invite);
        return saved;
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
    resend: (userId, businessId, inviteId, contact, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.resend_invite($1, $2, $3, $4, $5, decode($6, 'hex')) as answer",
          [businessId, inviteId, ...contactParams(contact), tokenHash],
        );
        const saved = resendAnswer.parse(row?.answer);
        if (saved.outcome === "resent") await countEmail(query, businessId, contact);
        return saved;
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
