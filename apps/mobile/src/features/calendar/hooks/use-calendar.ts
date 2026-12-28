// The calendar's read: the shown business's week, asked again every 15 s while it shows and the app is in front,
// and at once when either comes back. Rules in ../calendar.ts and ../calendar-read.ts.
import { type BusinessActions, codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { firstDay, refreshEvery, shownBusiness, shownDay, startPicks } from "../calendar";
import { calendarState, startsOn, type WeekAnswer, weekQuery } from "../calendar-read";

const errorOf = (error: Error | null) => (error ? (codeOf(error) ?? "internal_error") : null);
const goneOr = (answer: WeekAnswer | undefined, error: Error | null) =>
  answer?.kind === "refused" ? answer.code : errorOf(error);

export function useCalendar(businesses: BusinessActions) {
  const [picks, setPicks] = useState(startPicks);
  // By business, and kept while another week loads: "today" must not jump to the phone's meanwhile.
  const [zones, setZones] = useState<Record<string, string>>({});
  const businessId = shownBusiness(businesses, picks);
  const heldZone =
    zones[businessId ?? ""] ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
  const focused = useIsFocused();
  const appActive = useAppActive();

  const read = useQuery({
    ...weekQuery(api, { businessId, from: firstDay(picks, new Date(), heldZone) }),
    refetchInterval: ({ state }) =>
      refreshEvery({ appActive, focused, errorCode: goneOr(state.data, state.error) }),
  });
  const { data: answer, dataUpdatedAt, errorUpdatedAt, refetch } = read;
  const readZone = answer?.kind === "week" ? answer.week.timeZone : undefined;
  const timeZone = readZone ?? heldZone;
  useEffect(() => {
    if (businessId && readZone) setZones((held) => ({ ...held, [businessId]: readZone }));
  }, [businessId, readZone]);

  const isInFront = appActive && focused;
  const wasInFront = useRef(isInFront);
  useEffect(() => {
    // No business: `enabled` does not hold back a read asked by hand.
    if (isInFront && !wasInFront.current && businessId) void refetch();
    wasInFront.current = isInFront;
  }, [isInFront, businessId, refetch]);

  // The now line moves with each read, also one that failed.
  const now = new Date(Math.max(dataUpdatedAt, errorUpdatedAt) || Date.now());
  const day = shownDay(picks, now, timeZone);
  const from = firstDay(picks, now, timeZone);
  // The first read asks from the phone's today; the business can still be in another day.
  const isOtherWeek = answer?.kind === "week" && !startsOn(answer.week, from);
  const shownAnswer = isOtherWeek ? undefined : answer;
  const state = calendarState({
    isAllowed: businessId !== null,
    isPending: read.isPending || isOtherWeek,
    answer: shownAnswer,
    errorCode: errorOf(read.error),
  });
  return {
    picks,
    setPicks,
    state,
    readAgain: () => void refetch(),
    shown: {
      week: shownAnswer?.kind === "week" ? shownAnswer.week : undefined,
      timeZone,
      day,
      from,
      now,
      businessId,
    },
  };
}
