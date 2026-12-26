// Postgres side of InvitesRepo: identity.create_invite, resend_invite, pending_invites and
// preview_invite (20261223200000, B477), join_invite (B356) and cancel_invite. Hashes go as hex text and decode in SQL, so no driver bytea mapping.
import { INVITE_CHANNELS, type Invite, type InvitePreview, type PendingInvite } from "@jovi/shared";
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";
import type { EmailCap } from "../../../../platform/email-cap";
import { rateLimited } from "../../../../platform/errors";
import {
  type RateLimitFull,
  type RateLimits,
  retryAfterSeconds,
} from "../../../../platform/rate-limit";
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

// Only the two names, the end and the zone leave this file, whatever else the row holds (#539).
const previewAnswer = z
  .object({
    business_name: z.string(),
    invited_name: z.string(),
    expires_at: z.string(),
    time_zone: z.string(),
  })
  .transform(
    (p): InvitePreview => ({
      businessName: p.business_name,
      invitedName: p.invited_name,
      expiresAt: new Date(p.expires_at).toISOString(),
      timeZone: p.time_zone,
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
// spam (B477). Per address over all businesses. The day's cap on all our emails is platform/email-cap.
const EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;
const EMAILS_PER_BUSINESS = 20;
const EMAILS_PER_ADDRESS = 3;

/** Undoes the invite's transaction; turned into the 429 outside it. */
class EmailRefused extends Error {
  constructor(readonly full: RateLimitFull) {
    super(`invite email refused by ${full.name}`);
  }
}

type EmailDay = Awaited<ReturnType<EmailCap["open"]>>;

/** The 429 for a full check, with the day's alert when it was the day's cap. */
async function refused(full: RateLimitFull, today: EmailDay) {
  const held = today.heldBack(full);
  if (held) await today.tell(held);
  return rateLimited(full.name, retryAfterSeconds(held ? today.msToMidnight : full.waitMs));
}

export function createInvitesRepo(db: Db, rateLimits: RateLimits, emailCap: EmailCap): InvitesRepo {
  /**
   * Counts the email of an invite just saved. In its transaction and last, so a refused call
   * counts nothing, and a 429 undoes the invite and leaves the old one. An invite over the day's
   * cap is refused, not kept for later: its token is never stored (B467).
   */
  const countEmail = async (query: Query, today: EmailDay, businessId: string, email: string) => {
    const windowMs = EMAIL_WINDOW_MS;
    const full = await rateLimits.take(
      [
        {
          name: "invite_email_per_business",
          key: businessId,
          limit: EMAILS_PER_BUSINESS,
          windowMs,
        },
        { name: "invite_email_per_address", key: email, limit: EMAILS_PER_ADDRESS, windowMs },
        ...today.checks,
      ],
      query,
    );
    if (full) throw new EmailRefused(full);
  };

  /** Runs `save` as the caller. When it saved an invite with an email, that email is counted. */
  const saveInvite = async <Saved extends { outcome: string }>(
    userId: string,
    businessId: string,
    to: InviteContact,
    save: (query: Query) => Promise<Saved>,
  ): Promise<Saved> => {
    if (to.channel !== "email" || to.email === undefined) return db.asCaller(userId, save);
    const address = to.email;
    // Before the transaction, as it reads the owner on a connection of its own (B526).
    const today = await emailCap.open({ kind: "invite", businessId });
    let counted = false;
    try {
      const answer = await db.asCaller(userId, async (query) => {
        const saved = await save(query);
        if (saved.outcome === "created" || saved.outcome === "resent") {
          await countEmail(query, today, businessId, address);
          counted = true;
        }
        return saved;
      });
      // The alerts take counters of their own, so only after the transaction.
      if (counted) await today.tell(null);
      return answer;
    } catch (error) {
      if (!(error instanceof EmailRefused)) throw error;
      throw await refused(error.full, today);
    }
  };

  return {
    create: (userId, invite, tokenHash) =>
      saveInvite(userId, invite.businessId, invite, async (query) => {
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
        return createAnswer.parse(row?.answer);
      }),
    join: (userId, tokenHash, ownPhone) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.join_invite(decode($1, 'hex'), $2) as answer",
          [tokenHash, ownPhone],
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
      saveInvite(userId, businessId, contact, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.resend_invite($1, $2, $3, $4, $5, decode($6, 'hex')) as answer",
          [businessId, inviteId, ...contactParams(contact), tokenHash],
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
