// Mark paid over a list of who didn't pay: the job's own sheet when it was closed as not paid (B933), else its sent
// invoice's check. What it said stays over the list.
import { FormNote } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { MarkPaidCheck, type PaidNote } from "../../invoices";
import { MarkJobPaid } from "../../not-paid";
import { jobsToSettleKey, type ToPay } from "../jobs-to-settle";

export function usePayChecks() {
  const [toPay, setToPay] = useState<ToPay | null>(null);
  const [note, setNote] = useState<PaidNote | null>(null);
  const show = (next: ToPay | null, said: PaidNote | null = null) => {
    setToPay(next);
    setNote(said);
  };
  return { toPay, note, show };
}

type Checks = ReturnType<typeof usePayChecks>;

export function PaidLine({ note }: Pick<Checks, "note">) {
  if (!note) return null;
  return (
    <FormNote announce tone={note.isError ? "error" : "neutral"}>
      {note.text}
    </FormNote>
  );
}

export function PayChecks({
  checks: { toPay, show },
  businessId,
  canSend,
}: {
  checks: Checks;
  businessId: string;
  canSend: boolean;
}) {
  const queryClient = useQueryClient();
  const place = {
    businessId,
    canSend,
    onClose: (said: PaidNote | null) => show(null, said),
  };
  if (!toPay) return null;
  if ("job" in toPay) return <MarkJobPaid {...place} job={toPay.job} />;
  return (
    <MarkPaidCheck
      {...place}
      invoice={toPay.invoice}
      onChanged={() =>
        void queryClient.invalidateQueries({ queryKey: jobsToSettleKey(businessId) })
      }
    />
  );
}
