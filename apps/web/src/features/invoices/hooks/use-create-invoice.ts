// Create invoice (B562): one Idempotency-Key until it is answered, so Try again never makes two. The
// API picks the items; the page never copies an estimate or a price itself.
import type { HeldInvoice } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useActionKeys, useOneAction } from "../../ui";
import { createDraft, invoiceQuery } from "../api";
import { type Arrived, createRefusalText, type LineNotice } from "../invoices";
import { useFocusBack } from "./use-focus-back";

export type CreateNotice = LineNotice | { kind: "failed"; onRetry: () => void };

export function useCreateInvoice({
  businessId,
  jobId,
  online,
  arrived,
  onArrive,
}: {
  businessId: string;
  jobId: string;
  online: boolean;
  /** The job's invoice went right before, as its draft was deleted (B591). */
  arrived: Arrived | null;
  /** The invoice is about to show. */
  onArrive: (arrived: Arrived | null) => void;
}) {
  const client = useQueryClient();
  const query = invoiceQuery(businessId, jobId);
  const keys = useActionKeys();
  const [notice, setNotice] = useState<CreateNotice | null>(arrived?.notice ?? null);
  const { busy, isAlive, run, runAgain } = useOneAction({
    online,
    onStart: () => {
      focus.remember();
      setNotice(null);
      onArrive(null);
    },
    onError: explain,
  });
  const focus = useFocusBack(!busy, arrived !== null);

  async function explain(code: string | null, action: () => Promise<void>) {
    const line = createRefusalText(code);
    if (line === null) return setNotice({ kind: "failed", onRetry: () => runAgain(action) });
    if (code === "invoice_exists") onArrive({ notice: { kind: "refused", line } });
    else setNotice({ kind: "refused", line });
    await client.invalidateQueries({ queryKey: ["jobs"] });
  }

  const create = async () => {
    const answer = await keys.withKey(["create"], (idempotencyKey) =>
      createDraft({ businessId, jobId, idempotencyKey }),
    );
    // A read asked before the answer must not land over it.
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!isAlive()) return;
    onArrive({ notice: null });
    client.setQueryData<HeldInvoice | null>(query.queryKey, { current: answer, others: [] });
  };

  return { root: focus.root, busy, notice, onCreate: () => run(create) };
}
