// What My month, Compare and My week share (B462): how money and days are worded, how a read is
// asked and refused, and what shows while there is nothing to read.
// Spec: agent-os/specs/2026-12-23-2125-phone-my-month
import {
  type ApiClient,
  type ApiResult,
  type Cents,
  DEFAULT_LOCALE,
  formatMoney,
  insightHead,
  type OwnJobPay,
  type Refused,
  refusedOf,
  unlessRefused,
  valueOrThrow,
} from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { type TextKey, t } from "../../i18n";

export type Call = ApiClient["call"];

/** Who asks, of which business, and if it may be asked now. */
export interface OwnAsk {
  call: Call;
  userId: string;
  businessId: string;
  canOpen: boolean;
  /** Off in the back, so coming to the front reads again. */
  isFront: boolean;
}

/** Every read of a person's own pay starts with this, so a page can read them all again. */
export const ownPayKey = (userId: string) => ["ownPay", userId] as const;

/** The settle-up dates are History's reads, so they have its key and not a person's. */
export const SETTLE_UP_DAYS: QueryKey = ["historyMonths"];

/** Asks every read that is on again, and those under `also`; one that is off stays off. */
export const readPayAgain = (client: QueryClient, userId: string, also?: QueryKey) =>
  Promise.all(
    [ownPayKey(userId), ...(also ? [also] : [])].map((queryKey) =>
      client.refetchQueries({ queryKey, type: "active" }),
    ),
  );

/** Money leaves memory with the page; what is read again replaces what is shown. */
export const ownPayLife = { retry: 1, staleTime: 0, gcTime: 0 };

/** Insights asks the running month without its name: a page on that month opens with its answer, and reads again. */
export function sameMonth<T extends { month: string }>(
  client: QueryClient,
  key: QueryKey,
  month: string | null,
): T | undefined {
  const held = unlessRefused(client.getQueryData<T | Refused>(key));
  return held?.month === month ? held : undefined;
}

/** Asks; when the API says `path` is not there yet in this business (400), asks for its current one. */
export async function askOwn<T>(
  ask: (when: string | null) => Promise<ApiResult<T>>,
  when: string | null,
  path: "month" | "day",
): Promise<T | Refused> {
  let answer = await ask(when);
  const isTooNew =
    !answer.ok &&
    answer.status === 400 &&
    answer.error.details?.some((detail) => detail.path === path);
  if (when !== null && isTooNew) answer = await ask(null);
  return refusedOf(answer) ?? valueOrThrow(answer);
}

/** One read as the pages see it. */
export interface Read<T> {
  data: T | Refused | undefined;
  errorCode: string | null;
  isPending: boolean;
}

export const refusedBody = () => ({ kind: "refused" as const, text: t("myMonth.refused") });
export const loadingBody = () => ({ kind: "loading" as const, text: t("myMonth.loading") });
const isOfflineCode = (code: string | null) => code === "service_unavailable";
export const failedBody = (code: string | null) => ({
  kind: "failed" as const,
  text: t(isOfflineCode(code) ? "myMonth.offline" : "myMonth.failed"),
  retry: t("myMonth.retry"),
});

/** The line over numbers that were kept when the next read got no answer. */
export const staleLine = (code: string | null): string | null =>
  code === null ? null : t(isOfflineCode(code) ? "myMonth.staleOffline" : "myMonth.stale");

/** Whole dollars; never "-$0". */
export const roundDollars = (cents: number): number =>
  Math.sign(cents) * Math.round(Math.abs(cents) / 100) || 0;
const whole = new Intl.NumberFormat(DEFAULT_LOCALE, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export const showDollars = (amount: number): string => whole.format(amount);
export const dollars = (cents: number): string => showDollars(roundDollars(cents));
export const exact = (cents: number): string => formatMoney(cents as Cents);

/** "$1.1K" from $1,000 up, to fit a small square. Our own: iPhones have no compact numbers. */
export function shortDollars(cents: number): string {
  const amount = roundDollars(cents);
  const thousands = Math.abs(amount) / 1000;
  if (thousands < 1) return showDollars(amount);
  const short = thousands < 9.95 ? thousands.toFixed(1).replace(/\.0$/, "") : thousands.toFixed(0);
  return `${amount < 0 ? "-" : ""}$${short}K`;
}

type DayParts = Pick<Intl.DateTimeFormatOptions, "weekday" | "month" | "day">;
/**
 * A calendar day (yyyy-mm-dd) or month (yyyy-mm) in words: a label, so no time zone shift.
 * A formatter is slow to build, so each is built once, on first use.
 */
const inWords = (parts: DayParts) => {
  let format: Intl.DateTimeFormat | undefined;
  return (day: string) => {
    format ??= new Intl.DateTimeFormat(DEFAULT_LOCALE, { ...parts, timeZone: "UTC" });
    return format.format(new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`));
  };
};
export const longMonth = inWords({ month: "long" });
export const shortMonth = inWords({ month: "short" });
export const longDay = inWords({ month: "long", day: "numeric" });
export const shortDay = inWords({ month: "short", day: "numeric" });
export const fullDay = inWords({ weekday: "long", month: "long", day: "numeric" });
export const longWeekday = inWords({ weekday: "long" });
export const shortWeekday = inWords({ weekday: "short" });
export const letterWeekday = (day: string) => longWeekday(day).slice(0, 1);

export const dayOfMonth = (month: string, day: number) =>
  `${month}-${String(day).padStart(2, "0")}`;

/** "December 5: $1,204": a point of a chart, read aloud. */
export const dayAmount = (day: string, amount: string) =>
  t("myMonth.point", { day: longDay(day), amount });

/** A bar's length against the biggest, 0 to 1. A loss has no bar. */
export const sizeOf = (cents: number, biggest: number): number =>
  biggest > 0 ? Math.max(0, cents) / biggest : 0;

/** The title names something, or the topic is the title. */
export const headOf = insightHead;

const noZeros = (cents: number) =>
  formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

/** "$260 less $55 parts, your 35%": in words, so no ".00". */
export function payLine({ amountCents, partsCents, techPercent }: OwnJobPay): string {
  const key: TextKey = partsCents > 0 ? "myWeek.payParts" : "myWeek.pay";
  const amounts = { amount: noZeros(amountCents), parts: noZeros(partsCents) };
  return t(key, { ...amounts, percent: techPercent });
}
