// Pull back (B233): Undo on the "Job sent" toast. The offers or the assignment come back and the
// job returns to Unassigned, with no cancel and no reason. The database decides which.
// Spec: agent-os/specs/2026-12-18-1600-undo-job-sent
import type { Job } from "@jovi/shared";
import type { OutboxDeliverer } from "../../../platform/outbox";
import type { PullBackRepo } from "./ports";

export type PullBackError = { code: "not_found" | "illegal_status_change" };

type Result<T> = { ok: true; value: T } | { ok: false; error: PullBackError };

/** Rows one pull-back delivers; the timer takes the rest. Technical default, as for take back. */
const REQUEST_DELIVER_MAX = 5;

export const pullBackJob =
  ({
    pullBacks,
    outbox,
  }: {
    pullBacks: PullBackRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string },
  ): Promise<Result<{ job: Job; techNotified: boolean }>> => {
    const saved = await pullBacks.pullBack(userId, input);
    switch (saved.outcome) {
      case "pulled_back":
      case "unchanged":
        // A tech who had taken it gets job_changed from the outbox: send it now. deliverDue
        // never throws; the timer retries.
        if (saved.techNotified) await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return { ok: true, value: { job: saved.job, techNotified: saved.techNotified } };
      case "not_found":
        return { ok: false, error: { code: "not_found" } };
      case "illegal":
        return { ok: false, error: { code: "illegal_status_change" } };
    }
  };
