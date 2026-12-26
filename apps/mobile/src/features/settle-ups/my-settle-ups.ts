// The tech's My settle-ups (F5, F12, B317). The API answers only the caller's own balance and
// settle-ups; this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-21-1030-tech-my-settle-ups
import {
  type Balance,
  type BusinessActions,
  type CallInput,
  type Cents,
  DEFAULT_LOCALE,
  formatDay,
  formatMoney,
  listHistoryMonths,
  type listSettleUps,
  type SettleUpDay,
  type SettleUpsPage,
  seesOwnOnly,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  askSettleUps,
  canOpenSettleUps,
  type SettleUpsState,
  settleUpPeriod,
  settleUpRoute,
  shortDay,
  techSettleDirection,
} from "./settle-ups";

const money = (cents: number) => formatMoney(cents as Cents, DEFAULT_LOCALE);

// --- Entry ---

/**
 * The business for My settle-ups: the first (sorted id) where the person sees only their own
 * balance, the same rule as the Money tab's own balance cards. None for an owner or dispatcher.
 */
export const canOpenMySettleUps = (businesses: BusinessActions): string | null =>
  Object.keys(businesses)
    .sort()
    .find((id) => seesOwnOnly(businesses[id] ?? [])) ?? null;

export const mySettleUpsRoute = () => ({ pathname: "/settle-ups/mine" }) as const;

/** My settle-ups' row in Look back (B381), for someone who sees only their own balance. */
export const mySettleUpsLookBack = (businesses: BusinessActions) =>
  canOpenMySettleUps(businesses) === null
    ? null
    : ({
        id: "mySettleUps",
        title: t("mySettleUps.open"),
        line: t("mySettleUps.openLine"),
        icon: "wallet",
        href: mySettleUpsRoute(),
      } as const);

/** The Right now row opens the Money tab, with the balance and its lines. */
export const rightNowRoute = () => ({ pathname: "/money" }) as const;

/** Carries the business and side, so a tech who owns another business opens it as their own. */
export const pastRowRoute = (settlementId: string, businessId: string) =>
  ({
    pathname: settleUpRoute(settlementId).pathname,
    params: { settlementId, businessId, side: "mine" },
  }) as const;

export interface SettleUpOpener {
  businessId: string;
  /** Set when the tech opens their own settle-up; null for the owner. */
  techUserId: string | null;
}

/**
 * Who opens One settle-up, from its route params. `side=mine` counts only for a business where the
 * person sees only their own; else the owner's rule, then the tech's.
 */
export function openSettleUpAs(
  businesses: BusinessActions,
  userId: string,
  params: Readonly<Record<string, string | string[] | undefined>>,
): SettleUpOpener | null {
  const { businessId, side } = params;
  if (side === "mine" && typeof businessId === "string") {
    if (seesOwnOnly(businesses[businessId] ?? [])) {
      return { businessId, techUserId: userId };
    }
  }
  const owner = canOpenSettleUps(businesses);
  if (owner) return { businessId: owner, techUserId: null };
  const tech = canOpenMySettleUps(businesses);
  return tech ? { businessId: tech, techUserId: userId } : null;
}

// --- Asks ---

/** No techId: the API answers only the caller's own settle-ups. */
export const askMySettleUps = <T>(
  call: (route: typeof listSettleUps, input: CallInput<typeof listSettleUps>) => Promise<T>,
  businessId: string,
  cursor: string | undefined,
) => askSettleUps(call, businessId, null, cursor);

/** The settle-up day (B195), asked on each focus so a changed day shows at once. */
export const askMySettleUpDay = <T>(
  call: (route: typeof listHistoryMonths, input: CallInput<typeof listHistoryMonths>) => Promise<T>,
  businessId: string,
) => call(listHistoryMonths, { query: { businessId } });

// --- Words ---

export function mySettleUpsHeader(businessName: string | null) {
  return {
    eyebrow: t("mySettleUps.eyebrow"),
    title: t("mySettleUps.title"),
    subtitle: t("mySettleUps.subtitle", {
      business: businessName ?? t("mySettleUps.theBusiness"),
    }),
  };
}

function balanceLabel(cents: number, businessName: string | null): string {
  if (cents < 0) {
    return businessName === null
      ? t("money.you_owe")
      : t("mySettleUps.youOwe", { business: businessName });
  }
  if (cents > 0) {
    return businessName === null
      ? t("money.owed_to_you")
      : t("mySettleUps.owesYou", { business: businessName });
  }
  return t("money.settled");
}

export interface RightNowCard {
  title: string;
  /** "Since the last settle-up on Dec 12"; none before the first settle-up. */
  since: string | null;
  label: string;
  /** None when all settled. */
  amount: string | null;
  /** "Settle on Fri, Dec 25"; none when the day didn't load. */
  settleOn: string | null;
}

/** Only the caller's own row counts, even if the answer held another tech's. */
export function rightNowCard(input: {
  balances: readonly Balance[];
  userId: string;
  businessName: string | null;
  settleUpDay: SettleUpDay | null;
  lastClosedAt: string | null;
  timeZone: string;
}): RightNowCard {
  const cents = input.balances.find((row) => row.techId === input.userId)?.balanceCents ?? 0;
  return {
    title: t("mySettleUps.rightNow"),
    since:
      input.lastClosedAt === null
        ? null
        : t("mySettleUps.since", { day: shortDay(input.lastClosedAt, input.timeZone, null) }),
    label: balanceLabel(cents, input.businessName),
    amount: cents === 0 ? null : money(Math.abs(cents)),
    settleOn:
      input.settleUpDay === null
        ? null
        : t("mySettleUps.settleOn", { day: formatDay(input.settleUpDay.nextOn, DEFAULT_LOCALE) }),
  };
}

export interface PastRow {
  id: string;
  /** "Dec 12 · Bright Home paid you". */
  title: string;
  /** "9 jobs · Dec 7–12". */
  period: string;
  amount: string;
}

const myEmpty = () => ({ title: t("mySettleUps.empty"), body: t("mySettleUps.emptyBody") });

/** Every page loaded so far under one Past card, newest first as the API sends them. */
export function pastSection(input: {
  pages: readonly SettleUpsPage[];
  userId: string;
  businessName: string | null;
  now: Date;
}) {
  const rows: PastRow[] = input.pages.flatMap((page) =>
    page.items
      .filter((item) => item.techId === input.userId)
      .map((item) => ({
        id: item.id,
        title: t("mySettleUps.rowTitle", {
          day: shortDay(item.closedAt, page.timeZone, input.now),
          direction: techSettleDirection(item.amountCents, input.businessName),
        }),
        period: t("mySettleUps.rowPeriod", {
          jobs: t("settleUps.jobs", { count: item.jobs }),
          period: settleUpPeriod(item.firstMoveAt, item.closedAt, page.timeZone, input.now),
        }),
        amount: money(Math.abs(item.amountCents)),
      })),
  );
  return {
    title: t("mySettleUps.past"),
    subtitle: t("mySettleUps.newestFirst"),
    rows,
    empty: myEmpty(),
  };
}

// --- States ---

export type MySettleUpsState = SettleUpsState;

/**
 * One state for the screen, from the balance and settle-ups reads (undefined until loaded). A
 * failed name or settle-up day only drops its words, so it is not asked here.
 */
export function mySettleUpsState(input: {
  /** Either read was refused: neither shows. */
  refused?: boolean;
  isPending: boolean;
  errorCode: string | null;
  offline: boolean;
  balanceCents: number | undefined;
  settleUpCount: number | undefined;
}): MySettleUpsState {
  if (input.refused) return "refused";
  if (input.balanceCents !== undefined && input.settleUpCount !== undefined) {
    return input.balanceCents === 0 && input.settleUpCount === 0 ? "empty" : "ready";
  }
  if (input.isPending) return "loading";
  return input.offline ? "offline" : "failed";
}

export interface MySettleUpsStateCard {
  title: string;
  body: string | null;
  action: string | null;
}

/** The state card's words (design states-earnings); none when ready. */
export function mySettleUpsStateCard(state: MySettleUpsState): MySettleUpsStateCard | null {
  switch (state) {
    case "loading":
      return { title: t("mySettleUps.loading"), body: null, action: null };
    case "offline":
      return {
        title: t("mySettleUps.offline"),
        body: t("mySettleUps.offlineBody"),
        action: t("mySettleUps.checkConnection"),
      };
    case "failed":
      return {
        title: t("mySettleUps.failed"),
        body: t("mySettleUps.failedBody"),
        action: t("mySettleUps.retry"),
      };
    case "refused":
      return { title: t("settleUps.refused"), body: null, action: t("mySettleUps.retry") };
    case "empty":
      return { ...myEmpty(), action: null };
    case "ready":
      return null;
  }
}
