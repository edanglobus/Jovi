// The way picked in a check (B562): how it was paid, or "not paid yet" on a send. Who paid at the close
// never gets a bill that says money is due, so a done job starts with its own payment method.
import type { JobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { paidWithQuery } from "../api";
import type { SendWay } from "../invoices";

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
  /** undefined: nothing was pressed yet. */
  const [pressed, setPressed] = useState<SendWay | null | undefined>(undefined);
  const isDone = job.status === "done";
  const paidWith = useQuery({
    ...paidWithQuery(businessId, job.id),
    enabled: canSend && isDone,
  });
  // Not known (yet): nothing is picked, and the send waits for a pick.
  const suggested = isDone ? (paidWith.data ?? null) : "not_paid";
  return {
    /** null: nothing is picked. */
    way: pressed === undefined && isSending ? suggested : (pressed ?? null),
    onWay: (way: SendWay | null) => setPressed(way),
    /** A check opens: no pick of the one before stays. */
    startAgain: () => setPressed(undefined),
  };
}
