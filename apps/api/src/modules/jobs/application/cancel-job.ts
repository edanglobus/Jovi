// Owner cancels a job not yet done (F1 "cancel needs a reason and notifies the tech"). The
// database closes the job's offers and, for a taken job, tells its tech (job_changed); for a job
// not taken yet, each tech with an open offer (offer_canceled, B219).
import { err, type Job, ok, type Result } from "@jovi/shared";
import type { OutboxDeliverer } from "../../../platform/outbox";
import type { JobCancelRepo } from "./ports";

export type CancelJobError = "illegal_status_change" | "not_found";

/** Rows one cancel delivers; the timer takes the rest. Technical default, same as editJob. */
const REQUEST_DELIVER_MAX = 5;

export const cancelJob =
  ({ cancels, outbox }: { cancels: JobCancelRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; reason: string },
  ): Promise<Result<{ job: Job; techNotified: boolean }, CancelJobError>> => {
    const canceled = await cancels.cancel(userId, input.businessId, input.jobId, input.reason);
    switch (canceled.outcome) {
      case "canceled":
        // The database wrote the pushes to the outbox with the cancel. Deliver them in the
        // request; deliverDue never throws, the timer retries.
        if (canceled.techNotified || canceled.offersNotified > 0) {
          await outbox.deliverDue(REQUEST_DELIVER_MAX);
        }
        return ok({ job: canceled.job, techNotified: canceled.techNotified });
      case "illegal":
        return err("illegal_status_change");
      case "not_found":
        return err("not_found");
    }
  };
