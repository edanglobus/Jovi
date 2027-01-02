// The money page's state (open drawer) and its queries: balances, each tech's
// settlements for the history, the open tech's lines a page at a time, the open settlement and
// the open fix requests (B196) and their Accept and pay (B241).
// Asked again on window focus and on Try again (TanStack Query); no polling.
import {
  type Balance,
  codeOf,
  hasNobodyToSettle,
  type ListedLedgerEntry,
  type PaidRead,
  type Settlement,
} from "@jovi/shared";
import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useBusinesses, useUserId } from "../../auth";
import { useBusinessDay, useOnline, useReturnFocus } from "../../ui";
import { mayAccept } from "../accept";
import {
  jobsToSettleQuery,
  moneyKey,
  moneyPaidQuery,
  readBalances,
  readLines,
  readSettlement,
  readSettlements,
} from "../api";
import { type MoneyState, mayLookBack, maySettle, moneyBusiness, moneyState } from "../money";
import { disputedIds } from "../questions";
import { opensTech } from "../url";
import { readEnded } from "./read-ended";
import { useAccept } from "./use-accept";
import { useQuestions } from "./use-questions";
import { dropOldSquare, useSettle } from "./use-settle";
import { type MoneyUrl, useUrlDrawer } from "./use-url-drawer";

export type Selected =
  | { kind: "tech"; techId: string }
  | { kind: "settlement"; settlementId: string }
  | { kind: "questions" }
  | null;

/** What a press on it was remembered by, for the focus on closing. */
function openedBy(selected: Selected): string | null {
  if (selected?.kind === "tech") return selected.techId;
  if (selected?.kind === "settlement") return selected.settlementId;
  return selected?.kind ?? null;
}

/** The open tech's lines, as the drawer shows them. */
export type LinesView = {
  entries: ListedLedgerEntry[];
  /** "more_failed": the shown lines stay, the next page failed. */
  state: "loading" | "error" | "ready" | "more_failed";
  hasMore: boolean;
  onMore: () => void;
  onRetry: () => void;
};

/** Settlements of every tech read so far, and whether any tech's failed. */
export type HistoryView = {
  settlements: Settlement[];
  state: "loading" | "ready" | "error";
  onRetry: () => void;
};

export type SettlementView = {
  data: Awaited<ReturnType<typeof readSettlement>> | undefined;
  state: "loading" | "error" | "ready";
  onRetry: () => void;
};

function useLines(businessId: string | null, techId: string | null): LinesView {
  const query = useInfiniteQuery({
    queryKey: [...moneyKey(businessId ?? ""), "lines", techId],
    queryFn: ({ pageParam }) => readLines(businessId as string, techId as string, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: businessId !== null && techId !== null,
    // Amounts leave memory with the drawer.
    gcTime: 0,
  });
  const pages = query.data?.pages ?? [];
  return {
    entries: pages.flatMap((page) => page.items),
    state:
      pages.length === 0
        ? query.isError
          ? "error"
          : "loading"
        : query.isFetchNextPageError && !query.isFetchingNextPage
          ? "more_failed"
          : "ready",
    hasMore: query.hasNextPage,
    onMore: () => {
      if (!query.isFetchingNextPage) void query.fetchNextPage();
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}

/** One listSettlements per tech (pilot: 2 to 5 techs); no business-wide route yet. */
function useHistory(businessId: string | null, balances: Balance[] | undefined): HistoryView {
  const queries = useQueries({
    queries: (businessId === null ? [] : (balances ?? [])).map((one) => ({
      queryKey: [...moneyKey(businessId ?? ""), "settlements", one.techId],
      queryFn: () => readSettlements(businessId as string, one.techId),
    })),
  });
  return {
    settlements: queries.flatMap((query) => query.data?.items ?? []),
    state: queries.some((query) => query.isError)
      ? "error"
      : queries.some((query) => query.isPending)
        ? "loading"
        : "ready",
    onRetry: () => {
      for (const query of queries) if (query.isError) void query.refetch();
    },
  };
}

function useSettlement(businessId: string | null, settlementId: string | null): SettlementView {
  const query = useQuery({
    queryKey: [...moneyKey(businessId ?? ""), "settlement", settlementId],
    queryFn: () => readSettlement(businessId as string, settlementId as string),
    enabled: businessId !== null && settlementId !== null,
    gcTime: 0,
  });
  return {
    data: query.data,
    state: query.data ? "ready" : query.isError ? "error" : "loading",
    onRetry: () => {
      void query.refetch();
    },
  };
}

/** Nobody to settle with (B1018): Money is what customers paid and owe. Only the new look says so. False until the
 * techs and the balances are read: the page is then as for a team. */
function useAlone(
  businessId: string | null,
  balances: Balance[] | undefined,
  { techs, timeZone }: ReturnType<typeof useBusinessDay>,
) {
  const me = useUserId();
  const isAlone = balances !== undefined && hasNobodyToSettle(techs, balances, me);
  const { data, isError, refetch } = useQuery(
    moneyPaidQuery(isAlone ? businessId : null, timeZone),
  );
  const paid: PaidRead = { data, onRetry: isError && !data ? () => void refetch() : null };
  return { isAlone, paid };
}

export function useMoney(url?: MoneyUrl) {
  const businesses = useBusinesses();
  const businessId = moneyBusiness(businesses);
  const online = useOnline();
  const day = useBusinessDay(businessId);
  const [selected, setSelected] = useState<Selected>(null);
  const settle = useSettle(businessId);
  // A new business starts clean, set during render so nothing of A shows while B loads.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setSelected(null);
    settle.reset();
  }

  const query = useQuery({
    queryKey: [...moneyKey(businessId ?? ""), "balances"],
    queryFn: () => readBalances(businessId as string),
    enabled: businessId !== null,
    staleTime: 0,
  });
  const balances = query.data?.balances;
  const errorCode = query.error ? (codeOf(query.error) ?? "internal") : null;
  const state: MoneyState = moneyState(
    businessId,
    {
      isPending: query.isPending,
      hasData: balances !== undefined,
      isEmpty: balances !== undefined && balances.length === 0,
      errorCode,
      online,
    },
    day.zone,
  );
  // After a 403 or 404 held balances must not show, nor anything read with them.
  const shown = state === "error" || state === "no_access" ? undefined : balances;

  dropOldSquare(settle, (id) => shown?.find((one) => one.techId === id)?.balanceCents === 0);

  // Settled after all: cleared, not hidden, so new money owed doesn't bring the old failure back.
  if (shown?.some((one) => one.techId === settle.missed?.techId && one.balanceCents === 0)) {
    settle.clearMissed();
  }

  const toSettle = useQuery(jobsToSettleQuery(businessId)).data;
  const alone = useAlone(businessId, shown, day);
  const history = useHistory(businessId, shown);
  const techId = selected?.kind === "tech" ? selected.techId : null;
  const lines = useLines(businessId, techId);
  const settlementId = selected?.kind === "settlement" ? selected.settlementId : null;
  const settlement = useSettlement(businessId, settlementId);
  const questions = useQuestions(businessId);
  const accept = useAccept(businessId, mayAccept(businesses, businessId), questions.asks);

  const focus = useReturnFocus(openedBy(selected));
  const closeDrawer = () => {
    focus.closing();
    setSelected(null);
    settle.reset();
    accept.reset();
    urlDrawer.onClosed();
  };
  const settleUp = (id: string) => {
    const tech = shown?.find((one) => one.techId === id);
    if (!tech) return;
    setSelected({ kind: "tech", techId: id });
    settle.open(tech);
  };
  const showQuestions = () => {
    settle.reset();
    setSelected({ kind: "questions" });
    accept.reset();
  };
  const openQuestions = () => {
    urlDrawer.onOpened();
    focus.remember("questions");
    showQuestions();
    questions.onRefresh();
  };
  // Display only: the API decides who may close a week.
  const canSettle = maySettle(businesses, businessId);
  const urlDrawer = useUrlDrawer(url, {
    businessId,
    // With a date zone and after this visit's own read: held data may be of before a settle-up.
    ready:
      (state === "ready" || state === "empty") &&
      (opensTech(url?.search) ? readEnded(query) : questions.settled),
    // Just read, so not asked again as a press does.
    onQuestions: showQuestions,
    onSettle: (id) => {
      const owes = shown?.some((one) => one.techId === id && one.balanceCents !== 0);
      if (owes && canSettle) settleUp(id);
    },
    onTech: (id) => {
      if (shown?.some((one) => one.techId === id)) setSelected({ kind: "tech", techId: id });
    },
  });

  return {
    state,
    businessId,
    balances: shown,
    timeZone: day.timeZone,
    history,
    toSettle,
    ...alone,
    selected,
    lines,
    settlement,
    settle,
    questions,
    accept,
    disputed: disputedIds(questions.asks ?? []),
    canSettle,
    canLookBack: mayLookBack(businesses, businessId),
    // Offline (or the API unreachable) nothing can be sent. Stale too: the held amount
    // may be old, and closeSettlement refuses an amount that is not the live balance.
    canSend: online && state !== "offline" && state !== "stale",
    onSelectTech: (id: string) => {
      urlDrawer.onOpened();
      focus.remember(id);
      settle.reset();
      setSelected({ kind: "tech", techId: id });
    },
    onSettleUp: (id: string) => {
      urlDrawer.onOpened();
      focus.remember(id);
      settleUp(id);
    },
    onSelectSettlement: (id: string) => {
      urlDrawer.onOpened();
      focus.remember(id);
      settle.reset();
      setSelected({ kind: "settlement", settlementId: id });
    },
    onOpenQuestions: openQuestions,
    onCloseDrawer: closeDrawer,
    returnTo: focus.returnTo,
    onRetry: () => {
      if (day.zone === "failed") day.retry();
      // Both failed: one press asks for both.
      if (day.zone !== "failed" || query.isError) void query.refetch();
    },
  };
}

export type MoneyView = ReturnType<typeof useMoney>;
