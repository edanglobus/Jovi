// Fix the amount: what is typed, the API's split for it, and Save. Rules in ../fix-amount.ts.
import {
  isRefused,
  orRefused,
  previewJobCorrection,
  typedCents,
  unlessRefused,
} from "@jovi/shared";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";
import { api, isOffline, valueOrThrow } from "../../auth";
import { type FixForm, type FixOutcome, fixPage, fixSending } from "../fix-amount";

/** Ask for the split once the typing rests. */
const REST_MS = 250;

export function useFixAmount(
  { businessId, jobId, techName }: { businessId: string; jobId: string; techName: string | null },
  onSaved: () => void,
) {
  const client = useQueryClient();
  const [form, setForm] = useState<FixForm>({ priceText: null, reason: "" });
  const [asked, setAsked] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<FixOutcome | null>(null);
  /** A price whose save got no good answer: read again, it says if it landed. */
  const [unsure, setUnsure] = useState<number | null>(null);
  const [flow] = useState(() =>
    fixSending({ call: api.call, businessId, jobId, newKey: randomUUID }),
  );

  const read = useQuery({
    queryKey: ["fixAmount", businessId, jobId, asked],
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(
            await api.call(previewJobCorrection, {
              params: { jobId },
              query: { businessId, ...(asked !== null && { amountCents: asked }) },
            }),
          ).preview,
      ),
    // Money changes behind the page: nothing is kept for the next time it opens.
    staleTime: 0,
    gcTime: 0,
    // The price it closed at stays on the page while the next split loads.
    placeholderData: keepPreviousData,
  });
  const [saved, setSaved] = useState(unlessRefused(read.data));
  const answer = unlessRefused(read.data);
  // A refusal takes the money off the page, for good.
  const next = isRefused(read.data) ? undefined : (answer ?? saved);
  if (next !== saved) setSaved(next);
  const preview = answer ?? (read.isError ? saved : undefined);
  const page = preview && fixPage(form, preview, techName);
  const cents = page?.cents ?? null;

  useEffect(() => {
    const timer = setTimeout(() => setAsked(cents), REST_MS);
    return () => clearTimeout(timer);
  }, [cents]);

  // Not while a newer price is typed, and a retry on its way closes the page itself.
  const landed =
    !saving &&
    unsure !== null &&
    typedCents(form.priceText ?? "") === unsure &&
    answer?.now.amountCents === unsure;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the price is seen to be saved
  useEffect(() => {
    if (landed) onSaved();
  }, [landed]);

  const send = async (saidYes: boolean) => {
    if (!page?.toSend) return;
    setSaving(true);
    setOutcome(null);
    const went = await flow.send(page.toSend, saidYes);
    if (went === undefined) return;
    // The job, the lists, the balances and the numbers all show this money.
    if (went.kind === "saved" || (went.kind === "problem" && went.readAgain)) {
      void client.invalidateQueries();
    }
    // Saved: Save stays off while the page slides away.
    if (went.kind === "saved") return onSaved();
    setUnsure(went.kind === "problem" && went.readAgain ? page.toSend.cents : null);
    setSaving(false);
    setOutcome(went);
  };
  const edit = (next: Partial<FixForm>) => {
    setForm((now) => ({ ...now, ...next }));
    setOutcome(null);
  };

  return {
    page,
    /** The split for the typed price couldn't be read; Save still works. */
    splitFailed: read.isError,
    isOffline: isOffline(read.error),
    isLoading: read.isPending,
    retry: () => void read.refetch(),
    reason: form.reason,
    onPrice: (priceText: string) => edit({ priceText }),
    onReason: (reason: string) => edit({ reason }),
    saving,
    problem: outcome?.kind === "problem" ? outcome.line : null,
    asksParts: outcome?.kind === "confirm",
    onSave: () => void send(false),
    onSaveAnyway: () => void send(true),
    onKeepTyping: () => setOutcome(null),
  };
}
