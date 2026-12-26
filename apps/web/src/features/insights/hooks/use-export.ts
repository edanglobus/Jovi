// Export to Excel, shared by This month (B106), History (B211) and Compare (B239): ask, download,
// then the banner. A job list above EXPORT_INSTANT_MAX_JOBS goes to the queue instead, and its
// state is asked every EXPORT_POLL_MS while the tab shows and the browser is online (B303). A list
// that grew past the count before the export ran (instant 422 `export_too_large`) is queued too (B312).
import {
  codeOf,
  EXPORT_INSTANT_MAX_JOBS,
  isGoneCode,
  type JobFilters,
  type SavedExport,
} from "@jovi/shared";
import {
  type Mutation,
  type MutationState,
  type QueryClient,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { NOTIFICATIONS_KEY } from "../../notifications";
import { downloadFile, useVisible } from "../../ui";
import { countJobs, queueExport, readCompareExport, readExport, readSavedExport } from "../api";
import { EXPORT_POLL_MS, exportBanner, queuedBanner } from "../insights";
import { dropAfterRefusal, EXPORT_READ } from "./use-read";

/** Two months of one business (Compare, B239); else the job list's filters. */
export type CompareBody = { businessId: string; month: string; with: string };

/** What to export and how to name the file once the job count is known. */
export type ExportAsk = { body: JobFilters | CompareBody; fileName: (jobs: number) => string };

/** An ask as sent: with the queue id made once per ask, so a retry of the same POST reuses it. */
type ExportRun = ExportAsk & { queueId: string };

const readAsk = (body: ExportAsk["body"]) =>
  "with" in body ? readCompareExport(body) : readExport(body);

/** What a run ended with: the file downloaded, or the export queued. */
type Ran =
  | { kind: "file"; answer: Awaited<ReturnType<typeof readAsk>> }
  | { kind: "queued"; saved: SavedExport };

/** A run as the mutation cache holds it: its id (newer is larger) and a copy of its state. */
type Run = { id: number; state: MutationState<Ran, unknown, ExportRun> };

/** A job list (not Compare) in one business: counted first, so a big one can be queued. */
const isJobList = (body: ExportAsk["body"]): body is JobFilters & { businessId: string } =>
  !("with" in body) && typeof body.businessId === "string";

/** A refused export (count, file, queue or poll) drops what the cards of its business hold (B691). */
async function orDrop<T>(client: QueryClient, businessId: string | null, ask: () => Promise<T>) {
  try {
    return await ask();
  } catch (error) {
    if (isGoneCode(codeOf(error))) dropAfterRefusal(client, businessId);
    throw error;
  }
}

/** Count, then the file at once or the queue (B303); a list that grew since the count is queued (B312). */
async function runExport(asked: ExportRun): Promise<Ran> {
  const { body } = asked;
  if (!isJobList(body)) return downloaded(asked, await readAsk(body));
  const queue = async (): Promise<Ran> => ({
    kind: "queued",
    saved: await queueExport({ ...body, id: asked.queueId }),
  });
  if ((await countJobs(body)) > EXPORT_INSTANT_MAX_JOBS) return queue();
  try {
    return downloaded(asked, await readExport(body));
  } catch (error) {
    if (codeOf(error) === "export_too_large") return queue();
    throw error;
  }
}

/** Saves the file the instant export answered. */
function downloaded(asked: ExportRun, answer: Awaited<ReturnType<typeof readAsk>>): Ran {
  downloadFile(document, {
    name: asked.fileName(answer.jobs),
    mimeType: answer.mimeType,
    base64: answer.fileBase64,
  });
  return { kind: "file", answer };
}

/** A queued export's state in the query cache, by its own business (never the page's). */
const savedKey = (saved: SavedExport | null) => [
  "insights",
  EXPORT_READ,
  saved?.businessId ?? null,
  "saved",
  saved?.id ?? null,
];

const queuedOf = (run: Run | undefined) =>
  run?.state.data?.kind === "queued" ? run.state.data.saved : null;

/** The queued export's latest state: the poll's, else the queue's answer. A refused poll won't get a file. */
const savedState = (client: QueryClient, saved: SavedExport): SavedExport["state"] => {
  const poll = client.getQueryState<SavedExport>(savedKey(saved));
  return isGoneCode(codeOf(poll?.error)) ? "failed" : (poll?.data?.state ?? saved.state);
};

/** A queued export still building stays in view across a year, month or business change. */
const stillBuilding = (client: QueryClient, run: Run) => {
  const saved = queuedOf(run);
  return saved !== null && savedState(client, saved) === "building";
};

// A copy of the state, not the mutation: the mutation object stays the same, so it never renders.
const asRun = (one: Mutation): Run => ({ id: one.mutationId, state: one.state as Run["state"] });

/** What a run is of: its bounds and tech, or its two months. */
const askKey = (ask: ExportAsk | null | undefined) => {
  if (!ask) return null;
  const { body } = ask;
  return "with" in body
    ? `${body.month} ${body.with}`
    : `${body.from} ${body.to} ${body.techIds ?? ""}`;
};

/**
 * Same bounds, tech or months: a run for another year, month or tech is not this view's (B213). No business
 * check: runs are read by a key that holds the business, so they are always this business's.
 */
const sameAsk = (asked: ExportAsk | undefined, ask: ExportAsk | null) =>
  askKey(asked) === askKey(ask);

/** The newest ended run: it and older ones ended away from view (or were dropped), so none shows. */
const lastEnded = (runs: Run[]) =>
  Math.max(0, ...runs.filter((one) => one.state.status !== "pending").map((one) => one.id));

/** Asks a queued export's state every EXPORT_POLL_MS while it builds, the tab shows and online. */
function useSavedExport(saved: SavedExport | null, online: boolean) {
  const client = useQueryClient();
  const visible = useVisible();
  const building = saved !== null && savedState(client, saved) === "building";
  const query = useQuery({
    queryKey: savedKey(saved),
    queryFn: async () => {
      // Never null while enabled; the check keeps the types honest.
      if (saved === null) return null;
      const now = await orDrop(client, saved.businessId, () =>
        readSavedExport(saved.id, saved.businessId),
      );
      // Ready or failed: its notice is in the list now.
      if (now.state !== "building") void client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      return now;
    },
    enabled: building && visible && online,
    staleTime: 0,
    refetchInterval: (shown) =>
      (shown.state.data?.state ?? "building") === "building" ? EXPORT_POLL_MS : false,
  });
  if (saved === null) return null;
  if (isGoneCode(codeOf(query.error))) return { ...saved, state: "failed" as const };
  return { ...saved, state: query.data?.state ?? saved.state };
}

/**
 * One run at a time per business, any year or month (B217). Runs live in the mutation cache keyed by business, so a
 * business change or a remount still sees a running export; off while offline or with nothing to ask.
 */
export function useExport(businessId: string | null, online: boolean, ask: ExportAsk | null) {
  const mutationKey = ["insights", "export", businessId];
  const client = useQueryClient();
  const cache = client.getMutationCache();
  const cached = (): Run[] => cache.findAll({ mutationKey, exact: true }).map(asRun);
  const run = useMutation({
    mutationKey,
    // The client and the business it was sent for: the page may show another by the time it is refused.
    mutationFn: (asked: ExportRun, sent) =>
      orDrop(sent.client, asked.body.businessId ?? null, () => runExport(asked)),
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
  // The newest run of this year or month since the business came into view, or still building.
  const newest = runs
    .filter((one) => one.id > view.hidden || stillBuilding(client, one))
    .filter((one) => sameAsk(one.state.variables, ask))
    .at(-1);
  const last = newest?.state ?? null;
  const queued = useSavedExport(queuedOf(newest), online);
  const building = queued?.state === "building";
  const errorCode = last?.error ? (codeOf(last.error) ?? "internal") : null;
  const answer = last?.data?.kind === "file" ? last.data.answer : undefined;
  return {
    exporting,
    building,
    canExport: online && ask !== null && !exporting && !building,
    banner: queued
      ? queuedBanner(queued)
      : !last || last.status === "idle"
        ? null
        : exportBanner({ answer, errorCode }, businessId ?? ""),
    onExport: () => {
      if (ask && online && !exporting) run.mutate({ ...ask, queueId: crypto.randomUUID() });
    },
    // The same POST again keeps its id; a queued export that didn't finish is a new one.
    onRetryExport: () => {
      if (!last?.variables || exporting) return;
      run.mutate(queued ? { ...last.variables, queueId: crypto.randomUUID() } : last.variables);
    },
    // A running export is kept (its file still downloads); only a finished one is dropped.
    reset: () => {
      if (!exporting) setView({ businessId, hidden: lastEnded(cached()) });
    },
  };
}
