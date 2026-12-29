// The tech's ledger lines since the last settle-up, a page at a time (F5, B91): what to ask and
// what the list shows. Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines
import {
  isRefused,
  type ListedLedgerEntry,
  listLedgerEntries,
  pagesOrRefused,
  type Refused,
} from "@jovi/shared";
import { balanceState, seesOwnOnly } from "./balance";

/** Lines per page. */
export const LEDGER_LINES_PAGE = 20;

export type LinesPage = { items: ListedLedgerEntry[]; nextCursor: string | null };
export type LinesAsk = { businessId: string; techId: string };

export const ledgerLinesKey = (businessId: string, techId: string) =>
  ["ledgerLines", businessId, techId] as const;

/** Only someone who sees their own balance asks for their own lines; the owner waits for B89. */
export const linesAsk = (
  actions: readonly string[],
  businessId: string,
  techId: string,
): LinesAsk | null => (seesOwnOnly(actions) ? { businessId, techId } : null);

type ListInput = {
  query: { businessId: string; techId: string; limit: number; cursor?: string };
};

/** Asks one page. `call` is `api.call` (a fake in tests). */
export function askLinesPage<R>(
  call: (route: typeof listLedgerEntries, input: ListInput) => Promise<R>,
  ask: LinesAsk & { cursor: string | undefined },
): Promise<R> {
  const { businessId, techId, cursor } = ask;
  const query = { businessId, techId, limit: LEDGER_LINES_PAGE };
  return call(listLedgerEntries, { query: cursor === undefined ? query : { ...query, cursor } });
}

export const nextLinesCursor = (page: LinesPage | Refused): string | undefined =>
  isRefused(page) ? undefined : (page.nextCursor ?? undefined);

export type LinesView = {
  state: "loading" | "offline" | "failed" | "refused" | "settled" | "ready";
  lines: ListedLedgerEntry[];
  showMore: boolean;
  /** "Show more" failed: the shown lines stay and a retry shows. */
  moreFailed: boolean;
};

export function linesView(query: {
  pages: readonly (LinesPage | Refused)[] | undefined;
  isPending: boolean;
  errorCode: string | null;
  isFetchNextPageError: boolean;
}): LinesView {
  const pages = pagesOrRefused(query.pages);
  const none = { lines: [], showMore: false, moreFailed: false };
  if (isRefused(pages)) return { state: "refused", ...none };
  if (pages === undefined) {
    const state = balanceState({ ...query, hasData: false });
    return { state: state === "ready" ? "failed" : state, ...none };
  }
  const lines = pages.flatMap((one) => one.items);
  return {
    state: lines.length === 0 ? "settled" : "ready",
    lines,
    showMore: (pages.at(-1)?.nextCursor ?? null) !== null,
    moreFailed: query.isFetchNextPageError,
  };
}

/** False when the lines are of another amount than the one settled: a job closed since they were read. */
export const explains = (
  { lines, showMore }: Pick<LinesView, "lines" | "showMore">,
  settles: number | undefined,
): boolean =>
  settles === undefined || showMore || lines.reduce((sum, { cents }) => sum + cents, 0) === settles;

/**
 * What tapping a line does: with onAskFix (the tech's own balance, B69) a line with a job opens
 * "Question a line"; without it (the owner's by-tech screen) rows don't open anything.
 */
export function lineTap(
  entry: ListedLedgerEntry,
  onAskFix: ((jobId: string) => void) | undefined,
): (() => void) | undefined {
  const { jobId } = entry;
  if (!onAskFix || jobId === null) return undefined;
  return () => onAskFix(jobId);
}
