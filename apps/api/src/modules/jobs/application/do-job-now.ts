// Do a taken job now (B764): the database moves its planned time and tells its tech.
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type { JobNowOutcome, JobNowRepo } from "./ports";

export const doJobNow =
  ({ jobs, outbox }: { jobs: JobNowRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (...asked: Parameters<JobNowRepo["doNow"]>): Promise<JobNowOutcome> => {
    const answer = await jobs.doNow(...asked);
    // The push is in the outbox with the change. deliverDue never throws, the timer retries.
    if (answer.outcome === "saved" && answer.techNotified) {
      await outbox.deliverDue(REQUEST_DELIVER_MAX);
    }
    return answer;
  };
