// Waiting is not failing (B467). Spec: agent-os/specs/2026-12-23-1045-daily-email-cap

/**
 * Thrown by an outbox listener or a queue handler that can't do its work before `at`. The worker
 * keeps the row waiting until then and gives its try back: no retry is spent and nothing is
 * reported. At most 25 hours ahead (platform.event_later, platform.queue_later).
 */
export class TryLater extends Error {
  override name = "TryLater";
  constructor(readonly at: Date) {
    super(`try again at ${at.toISOString()}`);
  }
}
