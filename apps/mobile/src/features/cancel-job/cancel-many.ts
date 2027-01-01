// Cancels the chosen jobs with one reason (B943): the same call as one job's Cancel, once for each, so each has its
// own answer, history and message to its tech.
import { type ApiClient, cancelJob } from "@jovi/shared";
import { t } from "../../i18n";
import { toCancelInput } from "./cancel";

/** At a time, so a long list does not hold back the rest of the app. */
const TOGETHER = 5;

export interface JobToCancel {
  id: string;
  title: string;
}

export interface CancelAnswer {
  canceled: JobToCancel[];
  /** Another try can help. */
  failed: JobToCancel[];
  /** Closed, canceled or gone since, also when the answer of a first try got lost. */
  gone: JobToCancel[];
}

const IS_GONE = new Set(["illegal_status_change", "not_found"]);

export async function cancelAll(
  call: ApiClient["call"],
  businessId: string,
  jobs: readonly JobToCancel[],
  reason: string,
): Promise<CancelAnswer> {
  const all: CancelAnswer = { canceled: [], failed: [], gone: [] };
  for (let from = 0; from < jobs.length; from += TOGETHER) {
    const some = jobs.slice(from, from + TOGETHER);
    const answers = await Promise.all(
      some.map(({ id }) => call(cancelJob, toCancelInput(businessId, id, reason))),
    );
    some.forEach((job, at) => {
      const answer = answers[at];
      if (answer?.ok) all.canceled.push(job);
      else if (answer && IS_GONE.has(answer.error.code)) all.gone.push(job);
      else all.failed.push(job);
    });
  }
  return all;
}

const named = (jobs: readonly JobToCancel[]) => jobs.map(({ title }) => title).join(", ");

/** What happened, for the page; "2 jobs canceled. Closed or canceled already: Eva Lind." */
export function cancelText({ canceled, gone }: CancelAnswer): string {
  const count = canceled.length;
  return [
    count > 0 ? t("board.cancelMany.done", { count }) : null,
    gone.length > 0 ? t("board.cancelMany.gone", { jobs: named(gone) }) : null,
  ]
    .filter((one) => one !== null)
    .join(". ");
}

export const notCanceledText = (failed: readonly JobToCancel[]) =>
  t("board.cancelMany.failed", { jobs: named(failed) });
