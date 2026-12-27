// AdminChangeSaved listener (B681): one plain text email to one admin about a change on the admin
// page, so nobody can change a business, a plan or a switch unseen. The database writes one event per admin.
// Specs: agent-os/specs/2026-12-25-2350-paid-features/b681.md, b852.md
import { oneLine, PRODUCT_NAME } from "@jovi/shared";
import { z } from "zod";
import { type EmailCap, nextEmailDay } from "../../../platform/email-cap";
import { notRetriedReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { RateLimits } from "../../../platform/rate-limit";
import { TryLater } from "../../../platform/try-later";
import { changeSubject, changeTime, changeWords } from "../domain/admin-change";
import type { ChangeEmailFacts, ChangeEmails, EmailPort } from "./ports";

/** Written by billing.tell_admins (migration 20261230150000): ids only. */
export interface AdminChangeSaved {
  name: "AdminChangeSaved";
  /** Of a change for everyone only the oldest one, which carries the event: never name it. */
  businessId: string;
  occurredAt: string;
  payload: { changeId: string; adminId: string };
}

const payloadSchema = z.object({ changeId: z.uuid(), adminId: z.uuid() });

/**
 * For all admins together, a UTC day: 10 in all, the spare emails of the day. Else a stolen login
 * that saves 100 changes would use up the provider's 100 a day, and with them everyone's login codes.
 * Half is kept for the first email about each admin's changes (B852), so one busy admin can't make
 * the news of a stolen login wait. Limited too, as a login can change its email.
 */
export const FIRST_EMAILS_PER_DAY = 5;
export const OTHER_EMAILS_PER_DAY = 5;
const DAY_MS = 24 * 60 * 60_000;

/** The reason stays out: it is typed text, and the provider keeps the email. */
function changeEmail(facts: ChangeEmailFacts) {
  const business = oneLine(facts.business ?? "every business");
  return {
    subject: `${PRODUCT_NAME} admin: ${business}, ${changeSubject(facts)}`,
    text: [
      `Business: ${business}`,
      `Now: ${changeWords(facts)}`,
      `Changed by: ${facts.by ?? "an admin with no login email"}`,
      `When: ${changeTime(facts.at)}`,
      "",
      "Why it was changed is in History on the admin page.",
      'Was it none of you? Shut that login out: "The admin page: who may open it" in infra/README.md.',
    ].join("\n"),
  };
}

/** Throws when the provider is unavailable, so the outbox retries with the same idempotency key. */
export const emailAdminChange = ({
  changes,
  email,
  emailCap,
  rateLimits,
  supportEmail,
  logger,
  errorReporter,
}: {
  changes: ChangeEmails;
  email: EmailPort;
  emailCap: Pick<EmailCap, "countNotice" | "tellFull">;
  rateLimits: RateLimits;
  /** SUPPORT_EMAIL, for an admin with no login email. */
  supportEmail: string | undefined;
  logger: Logger;
  errorReporter: ErrorReporter;
}) => {
  /** Counted before the send. A retry of the same email was counted already and goes out. */
  const waitForRoom = async (
    key: string,
    { by, at }: Pick<ChangeEmailFacts, "by" | "at">,
    ids: { changeId: string; adminId: string },
  ) => {
    const day = new Date().toISOString().slice(0, 10);
    const check = (name: string, of: string, limit: number) => ({
      name,
      key: of,
      limit,
      windowMs: DAY_MS,
    });
    const once = check("admin_change_once", `${day}:${key}`, 1);
    // The day of the change: one that waited since yesterday doesn't use up today's first.
    const changeDay = new Date(at).toISOString().slice(0, 10);
    const who = `${changeDay}:${ids.adminId}:${by ?? "no_email"}`;
    const notFirst = await rateLimits.take([
      once,
      check("admin_change_first", who, 1),
      check("admin_change_firsts", day, FIRST_EMAILS_PER_DAY),
    ]);
    // Null: a first one. `once`: a retry, counted already.
    if (notFirst === null || notFirst.name === once.name) return;

    const all = check("admin_change_emails", day, OTHER_EMAILS_PER_DAY);
    const full = await rateLimits.take([once, all]);
    if (full?.name !== all.name) return;
    // So many changes in a day may be a stolen login: say it now, not with tomorrow's emails.
    await emailCap.tellFull("admin_change_emails_full", ids);
    throw new TryLater(nextEmailDay());
  };

  return async (event: { name: string; payload: unknown }): Promise<void> => {
    const { changeId, adminId } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, changeId, adminId });
    const facts = await changes.facts(changeId, adminId);
    if (!facts) {
      log.info("admin change email skipped", { reason: "not_an_admin" });
      return;
    }
    const to = facts.email ?? supportEmail;
    if (!to) {
      log.warn("admin change email skipped", { reason: "support_email_not_set" });
      return;
    }
    const idempotencyKey = `admin-change-${changeId}-${adminId}`;
    await waitForRoom(idempotencyKey, facts, { changeId, adminId });
    try {
      await email.send({ to, ...changeEmail(facts), idempotencyKey });
    } catch (error) {
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("admin change email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, changeId, reason });
      return;
    }
    // After the send, so tries that failed don't use up the spare emails of the day.
    await emailCap.countNotice("admin_change");
    log.info("admin change email sent", { reason: "sent" });
  };
};
