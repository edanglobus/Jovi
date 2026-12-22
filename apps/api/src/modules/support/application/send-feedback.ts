// Send feedback (B327): any member of the business, from the help screen. Order: live membership,
// then the Idempotency-Key (a retry gets the first answer and spends no count), then the rate
// limits per person and per business, then the row with its FeedbackSent event. The email goes
// after the commit.
// Spec: agent-os/specs/2026-12-22-0500-feedback
import type { FeedbackInput, SentFeedback } from "@jovi/shared";
import { type RateLimits, retryAfterSeconds } from "../../../platform/rate-limit";
import type { FeedbackRepo } from "./ports";

// Technical defaults, not product rules: nobody sends 5 messages an hour by hand, and a stuck
// retry loop or a stolen token can't flood the support inbox (a pilot business has 3 to 4 people).
export const FEEDBACK_PER_USER = 5;
export const FEEDBACK_PER_USER_WINDOW_MS = 60 * 60_000;
export const FEEDBACK_PER_BUSINESS = 30;
export const FEEDBACK_PER_BUSINESS_WINDOW_MS = 24 * 60 * 60_000;

export type SendFeedbackAnswer =
  | { ok: true; value: SentFeedback }
  | { ok: false; error: "not_found" | "idempotency_key_reused" }
  | { ok: false; error: "rate_limited"; limit: string; retryAfterSeconds: number };

export const sendFeedback =
  ({ feedback, rateLimits }: { feedback: FeedbackRepo; rateLimits: RateLimits }) =>
  async (
    userId: string,
    businessId: string,
    input: FeedbackInput,
    once: { key: string; requestHash: string },
  ): Promise<SendFeedbackAnswer> => {
    const checked = await feedback.check(userId, { businessId, ...once });
    switch (checked.outcome) {
      case "not_found":
        return { ok: false, error: "not_found" };
      case "reused":
        return { ok: false, error: "idempotency_key_reused" };
      case "repeat":
        return { ok: true, value: checked.feedback };
      case "new":
        break;
    }
    // Both or neither: a refused send spends no count. A taken count is spent before `send`, so a
    // race (membership removed meanwhile) or a DB error after this still spends it. Accepted for pilot.
    const full = await rateLimits.take([
      {
        name: "feedback_per_user",
        key: userId,
        limit: FEEDBACK_PER_USER,
        windowMs: FEEDBACK_PER_USER_WINDOW_MS,
      },
      {
        name: "feedback_per_business",
        key: businessId,
        limit: FEEDBACK_PER_BUSINESS,
        windowMs: FEEDBACK_PER_BUSINESS_WINDOW_MS,
      },
    ]);
    if (full) {
      return {
        ok: false,
        error: "rate_limited",
        limit: full.name,
        retryAfterSeconds: retryAfterSeconds(full.waitMs),
      };
    }
    const saved = await feedback.send(userId, { businessId, input, ...once });
    switch (saved.outcome) {
      case "sent":
      case "repeat":
        return { ok: true, value: saved.feedback };
      case "reused":
        return { ok: false, error: "idempotency_key_reused" };
      case "not_found":
        return { ok: false, error: "not_found" };
    }
  };
