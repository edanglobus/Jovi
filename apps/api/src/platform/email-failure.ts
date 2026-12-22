// One retry rule for every email listener (messaging, support). Application code may not import
// integrations/, so the rule reads the failure's reason by shape (integrations/email
// EmailSendFailed: rejected, not_allowed, unavailable).

/**
 * The provider's answer when a retry can't fix it (rejected, not_allowed), else undefined: the
 * listener rethrows so the outbox retries.
 */
export function notRetriedReason(error: unknown): string | undefined {
  const reason = (error as { reason?: unknown } | null)?.reason;
  return reason === "rejected" || reason === "not_allowed" ? reason : undefined;
}
