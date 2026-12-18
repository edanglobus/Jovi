// Export to Excel, shared by This month (B106) and History (B211): ask, download, then the banner.
import type { JobFilters } from "@jovi/shared";
import {
  type Mutation,
  type MutationState,
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { codeOf } from "../../../api-failure";
import { readExport } from "../api";
import { downloadFile } from "../download";
import { exportBanner } from "../insights";

/** What to export and how to name the file once the job count is known. */
export type ExportAsk = { body: JobFilters; fileName: (jobs: number) => string };

/** A run as the mutation cache holds it: its id (newer is larger) and a copy of its state. */
type Run = {
  id: number;
  state: MutationState<Awaited<ReturnType<typeof readExport>>, unknown, ExportAsk>;
};

// A copy of the state, not the mutation: the mutation object stays the same, so it never renders.
const asRun = (one: Mutation): Run => ({ id: one.mutationId, state: one.state as Run["state"] });

/**
 * Same bounds: a run for another year or month is not this view's (B213). No business check: runs
 * are read by a key that holds the business, so they are always this business's.
 */
const sameAsk = (asked: ExportAsk | undefined, ask: ExportAsk | null) =>
  asked?.body.from === ask?.body.from && asked?.body.to === ask?.body.to;

/** The newest ended run: it and older ones ended away from view (or were dropped), so none shows. */
const lastEnded = (runs: Run[]) =>
  Math.max(0, ...runs.filter((one) => one.state.status !== "pending").map((one) => one.id));

/**
 * One run at a time per business, any year or month (B217). Runs live in the mutation cache keyed by business, so a
 * business change or a remount still sees a running export; off while offline or with nothing to ask.
 */
export function useExport(businessId: string | null, online: boolean, ask: ExportAsk | null) {
  const mutationKey = ["insights", "export", businessId];
  const cache = useQueryClient().getMutationCache();
  const cached = (): Run[] => cache.findAll({ mutationKey, exact: true }).map(asRun);
  const run = useMutation({
    mutationKey,
    mutationFn: async (asked: ExportAsk) => {
      const answer = await readExport(asked.body);
      downloadFile(document, {
        name: asked.fileName(answer.jobs),
        mimeType: answer.mimeType,
        base64: answer.fileBase64,
      });
      return answer;
    },
  });
  // Only the subscription: it re-renders when a run of this business changes. The runs themselves
  // are read from the cache in this render, by this render's key, so the first render on a new
  // business never holds the old business's runs (some TanStack v5 versions read filters late).
  useMutationState({ filters: { mutationKey, exact: true }, select: asRun });
  const runs = cached();
  // Runs that ended before this business came into view never show (set during render, so the
  // first frame on a new business has no old banner).
  const [view, setView] = useState(() => ({ businessId, hidden: lastEnded(cached()) }));
  if (view.businessId !== businessId) setView({ businessId, hidden: lastEnded(cached()) });
  const exporting = runs.some((one) => one.state.status === "pending");
  // The newest run of this business since it came into view, if it asked for this year or month.
  const newest = runs.filter((one) => one.id > view.hidden).at(-1);
  const last = newest && sameAsk(newest.state.variables, ask) ? newest.state : null;
  const errorCode = last?.error ? (codeOf(last.error) ?? "internal") : null;
  return {
    exporting,
    canExport: online && ask !== null && !exporting,
    banner:
      !last || last.status === "idle"
        ? null
        : exportBanner({ answer: last.data, errorCode }, businessId ?? ""),
    onExport: () => {
      if (ask && online && !exporting) run.mutate(ask);
    },
    onRetryExport: () => {
      if (last?.variables && !exporting) run.mutate(last.variables);
    },
    // A running export is kept (its file still downloads); only a finished one is dropped.
    reset: () => {
      if (!exporting) setView({ businessId, hidden: lastEnded(cached()) });
    },
  };
}
