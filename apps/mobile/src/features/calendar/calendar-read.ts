// One business's week: what is asked, the state it is in, its words, and which parts of the page show then.
// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4
import {
  type ApiClient,
  type Calendar,
  calendarRequest,
  codeOf,
  getCalendar,
  isGoneCode,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
import { calendarQueryKey } from "./calendar";

export type WeekAnswer = { kind: "week"; week: Calendar } | { kind: "refused"; code: string };

/**
 * A refusal is an answer, not an error: TanStack Query keeps the last good data under an error, so
 * the names would come back when the next read gets no answer.
 */
async function readWeek(
  api: Pick<ApiClient, "call">,
  query: { businessId: string; from: string; days: number },
): Promise<WeekAnswer> {
  try {
    const answer = await api.call(getCalendar, { query: { ...query, includeCanceled: "true" } });
    return { kind: "week", week: valueOrThrow(answer) };
  } catch (error) {
    const code = codeOf(error);
    if (code !== null && isGoneCode(code)) return { kind: "refused", code };
    throw error;
  }
}

/** The week `day` is in. No business: nobody to ask for, so nothing is asked. */
export function weekQuery(
  api: Pick<ApiClient, "call">,
  { businessId, day }: { businessId: string | null; day: string },
) {
  const { from, days } = calendarRequest("week", day);
  const id = businessId ?? "";
  return queryOptions({
    queryKey: calendarQueryKey(id, from, days),
    queryFn: () => readWeek(api, { businessId: id, from, days }),
    enabled: businessId !== null,
    // Back in front: read at once, don't wait for the next tick.
    staleTime: 0,
    // Names and addresses leave memory once the calendar is off screen.
    gcTime: 0,
  });
}

/** Is `day` in this week? Days of two weeks must not mix on the page. */
export const holdsDay = (week: Calendar, day: string): boolean =>
  calendarRequest("week", day).from === week.from;

export type CalendarState = "loading" | "failed" | "offline" | "refused" | "stale" | "ready";

export function calendarState(read: {
  isAllowed: boolean;
  isPending: boolean;
  answer: WeekAnswer | undefined;
  errorCode: string | null;
}): CalendarState {
  const { isAllowed, isPending, answer, errorCode } = read;
  if (!isAllowed || answer?.kind === "refused") return "refused";
  if (answer) return errorCode === null ? "ready" : "stale";
  if (isPending) return "loading";
  return errorCode === "service_unavailable" ? "offline" : "failed";
}

interface StateWords {
  title: string;
  body: string | null;
  tryAgain: boolean;
}

export function stateWords(state: CalendarState): StateWords | null {
  switch (state) {
    case "loading":
      return { title: t("calendar.loading"), body: null, tryAgain: false };
    case "failed":
      return { title: t("calendar.failed"), body: t("calendar.failedBody"), tryAgain: true };
    case "offline":
      return { title: t("calendar.offline"), body: t("calendar.offlineBody"), tryAgain: true };
    case "refused":
      return { title: t("calendar.noAccess"), body: null, tryAgain: false };
    case "stale":
      return { title: t("calendar.stale"), body: null, tryAgain: false };
    case "ready":
      return null;
  }
}

export type PagePart = "businesses" | "strip" | "techs" | "day";

/** The business chips always stay, so another business is one press away. */
export function pageParts(state: CalendarState): PagePart[] {
  if (state === "refused") return ["businesses"];
  if (state === "ready" || state === "stale") return ["businesses", "strip", "techs", "day"];
  return ["businesses", "strip"];
}
