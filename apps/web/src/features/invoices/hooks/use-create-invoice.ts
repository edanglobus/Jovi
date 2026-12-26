// Create invoice (B562): one Idempotency-Key until it is answered, so Try again never makes two. The
// API picks the items; the page never copies an estimate or a price itself.
import type { HeldInvoice } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useActionKeys, useOneAction } from "../../ui";
import { createDraft, invoiceQuery } from "../api";
import { createRefusalText } from "../invoices";
import { useFocusBack } from "./use-focus-back";

export type CreateNotice =
  | { kind: "refused"; line: string }
  | { kind: "failed"; onRetry: () => void };

export function useCreateInvoice({
  businessId,
  jobId,
  online,
  onArrive,
}: {
  businessId: string;
  jobId: string;
  online: boolean;
  /** The invoice is about to show: `line` is what the person must know about it. */
  onArrive: (line: string | null) => void;
}) {
  const client = useQueryClient();
  const query = invoiceQuery(businessId, jobId);
  const keys = useActionKeys();
  const [notice, setNotice] = useState<CreateNotice | null>(null);
  const { busy, isAlive, run, runAgain } = useOneAction({
    online,
    onStart: () => {
      focus.remember();
      setNotice(null);
    },
    onError: explain,
  });
  const focus = useFocusBack(!busy);

  async function explain(code: string | null, action: () => Promise<void>) {
    const line = createRefusalText(code);
    if (line === null) return setNotice({ kind: "failed", onRetry: () => runAgain(action) });
    if (code === "invoice_exists") onArrive(line);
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
    onArrive(null);
    client.setQueryData<HeldInvoice | null>(query.queryKey, { current: answer, others: [] });
  };

  return { root: focus.root, busy, notice, onCreate: () => run(create) };
}
