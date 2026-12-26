// What a failed email send says, for every module. Application code may not import integrations/,
// so the reason is read by shape (integrations/email EmailSendFailed).

const portReasons = ["rejected", "not_allowed", "quota", "already_sent", "unavailable"] as const;

/** Safe to log: the email port's own reason, else `failed`. Never the error's text. */
export type SafeEmailFailReason = (typeof portReasons)[number] | "failed";

export function emailFailReason(error: unknown): SafeEmailFailReason {
  const reason = (error as { reason?: unknown } | null | undefined)?.reason;
  return portReasons.find((known) => known === reason) ?? "failed";
}

/**
 * The provider's answer when a retry can't fix it (rejected, not_allowed), else undefined: the
 * listener rethrows so the outbox retries.
 */
export function notRetriedReason(error: unknown): string | undefined {
  const reason = emailFailReason(error);
  return reason === "rejected" || reason === "not_allowed" ? reason : undefined;
}
