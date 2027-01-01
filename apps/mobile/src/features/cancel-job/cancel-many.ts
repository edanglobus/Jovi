// Cancels the chosen jobs with one reason (B943): the same call as one job's Cancel, once for each, so each has its
// own answer, history and message to its tech.
import { type ApiClient, cancelJob } from "@jovi/shared";
import { toCancelInput } from "./cancel";

/** At a time, so a long list does not hold back the rest of the app. */
const TOGETHER = 5;

export interface JobToCancel {
  id: string;
  title: string;
}

/** The answer is those that are not canceled. */
export async function cancelAll(
  call: ApiClient["call"],
  businessId: string,
  jobs: readonly JobToCancel[],
  reason: string,
): Promise<JobToCancel[]> {
  const failed: JobToCancel[] = [];
  for (let from = 0; from < jobs.length; from += TOGETHER) {
    const some = jobs.slice(from, from + TOGETHER);
    const answers = await Promise.all(
      some.map(({ id }) => call(cancelJob, toCancelInput(businessId, id, reason))),
    );
    failed.push(...some.filter((_, at) => answers[at]?.ok !== true));
  }
  return failed;
}
