// What is left to do on a closed job's money: mark it paid when it closed as not paid (B933), else fix the amount.
import type { JobDetail } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { type PaidNote, toMarkPaid } from "../../not-paid";
import type { ClosedAction } from "../components/MoneyCard";
import { canFixAmount, type PastJobState } from "../past-job";

/** While the job can't be read, what was open over it closes too. */
export function useClosedAction(
  businessId: string,
  past: { state: PastJobState; job?: JobDetail | undefined },
  onFix: () => void,
) {
  const job = past.state === "ready" ? (past.job ?? null) : null;
  const me = useSignedIn();
  const actions = me?.businesses[businessId] ?? [];
  const [isPaying, setIsPaying] = useState(false);
  const [note, setNote] = useState<PaidNote | null>(null);
  const unpaid =
    job &&
    toMarkPaid({ ...job, customerName: job.customer?.name ?? null }, actions, me?.userId ?? null);
  // It doesn't open again by itself.
  if (isPaying && !unpaid) setIsPaying(false);

  const actionOf = (): ClosedAction | null => {
    if (unpaid) return { label: t("notPaid.send"), isMain: true, onPress: () => setIsPaying(true) };
    // There is no amount to fix before it is paid, nor on a canceled job.
    if (job?.notPaid || job?.status === "canceled" || !canFixAmount(actions)) return null;
    return { label: t("pastJob.fix"), isMain: false, onPress: onFix };
  };
  return {
    action: actionOf(),
    note,
    paying: isPaying ? unpaid : null,
    onPaid: (said: PaidNote | null) => {
      setIsPaying(false);
      setNote(said);
    },
  };
}
