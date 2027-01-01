// The way picked in a check (B562): how it was paid, or "not paid yet" on a send. Who paid at the close
// never gets a bill that says money is due, so a done job starts with its own payment method.
import type { JobDetail, SendWay } from "@jovi/shared";
import {
  type FetchQueryOptions,
  type QueryKey,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { jobQuery, paidWithQuery } from "../api";

export function usePaidWay({
  businessId,
  job,
  canSend,
  isSending,
}: {
  businessId: string;
  job: Pick<JobDetail, "id" | "status">;
  canSend: boolean;
  /** The open check is that of a send. */
  isSending: boolean;
}) {
  const client = useQueryClient();
  const isDone = job.status === "done";
  const paidWith = useQuery({
    ...paidWithQuery(businessId, job.id),
    enabled: canSend && isDone,
  });
  // Not known (yet): nothing is picked, and the send waits for a pick.
  const suggested = isDone ? (paidWith.data ?? null) : "not_paid";
  /** The last pick, and what was suggested then; null: nothing was pressed yet. */
  const [last, setLast] = useState<{ way: SendWay | null; over: SendWay | null } | null>(null);
  // A send's pick from before the job was closed no longer counts: the customer may have paid since.
  const isOld = last !== null && isDone === (last.over === "not_paid");
  const pressed = isSending && isOld ? null : last;

  /** As it is now: a read that was already on its way may be from before. */
  async function readNow<T, K extends QueryKey>(query: FetchQueryOptions<T, Error, T, K>) {
    await client.cancelQueries({ queryKey: query.queryKey });
    return client.fetchQuery(query);
  }

  /**
   * Reads the job, and a done one's payment method, again right before a send. "changed": the way was
   * picked over what is no longer so, and is asked again. Throws when they can't be read.
   */
  async function jobNow(way: SendWay): Promise<"same" | "changed" | "jobCanceled" | "notFound"> {
    const now = await readNow(jobQuery(businessId, job.id));
    if (now === null) return "notFound";
    if (now.status === "canceled") return "jobCanceled";
    if ((now.status === "done") !== isDone) return "changed";
    if (!isDone) return "same";
    const known = pressed ? pressed.over : suggested;
    const paid = await readNow(paidWithQuery(businessId, job.id)).catch((error: unknown) => {
      if (paidWith.data !== undefined) throw error;
      // Never read: the person picked by hand, knowing the job is done.
      return known;
    });
    return paid === known || paid === way ? "same" : "changed";
  }

  return {
    jobNow,
    paidWith: isDone ? (paidWith.data ?? null) : null,
    /** null: nothing is picked. */
    way: pressed ? pressed.way : isSending ? suggested : null,
    onWay: (way: SendWay | null) => setLast({ way, over: suggested }),
    /** A check opens: no pick of the one before stays. */
    startAgain: () => setLast(null),
  };
}
