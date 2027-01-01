// What the owner's Today in the new look reads (B899), the same reads as today's page.
import { businessClock, firstNameOf } from "@jovi/shared";
import { useOffline, type useSignedIn } from "../../auth";
import {
  boardBusinesses,
  daysOf,
  nothingToday,
  quietDay,
  useBoards,
  useMayShowGetStarted,
} from "../../board";
import { useMyName } from "../../me";
import { hasScheduleRow } from "../../my-schedule";
import { useBusinessNames } from "../../shell";
import { acceptsJobs, jobRoute, useTechDay, useWaitingJobs } from "../../tech-job";
import { shownParts, type TodayPart, todayParts } from "../today";
import { useOffers } from "./use-offers";

export function useOwnerDay({ businesses, userId }: NonNullable<ReturnType<typeof useSignedIn>>) {
  const reads = useBoards(boardBusinesses(businesses));
  const names = useBusinessNames(userId, reads.length > 1);
  const tech = useTechDay(hasScheduleRow(businesses));
  const days = daysOf(reads, { businesses, me: { userId, jobRoute }, waiting: useWaitingJobs() });
  const isDayQuiet = days.length === reads.length && days.every(({ day }) => day.isQuiet);
  const { offers, switches } = useOffers(acceptsJobs(businesses), tech, isDayQuiet);
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const kinds = new Set<TodayPart["kind"]>(
    todayParts(businesses, { hasNextJob: Boolean(tech.day?.next) }).map(({ kind }) => kind),
  );
  // Jobs of a business with no board of theirs are on no board.
  const worksElsewhere = kinds.has("laterOwn");
  const isFreeElsewhere = !worksElsewhere || (tech.day !== undefined && !tech.day.next);
  const isQuiet = isDayQuiet && (!kinds.has("offers") || offers.count === 0) && isFreeElsewhere;
  const isFirstDay = useMayShowGetStarted(reads.map(({ businessId }) => businessId));
  const welcomes =
    isFirstDay && reads.length === 1 && isQuiet && nothingToday(days)
      ? reads[0]?.businessId
      : undefined;
  return {
    days,
    tech,
    timeZone,
    worksElsewhere,
    has: (kind: TodayPart["kind"]) => kinds.has(kind),
    shown: shownParts({ offers, tech, boards: reads, isOffline: useOffline() }),
    name: firstNameOf(useMyName()) || null,
    switches,
    /** Two boards need their names; one is the person's only one. */
    nameOf: (businessId: string): string | null =>
      (reads.length > 1 && names?.find(({ id }) => id === businessId)?.name) || null,
    /** The business's day, never the phone's: it ends at 00:00 there. */
    today: days[0]?.board.day ?? businessClock(new Date(), timeZone).day,
    /** Nothing left to do in any business, and nothing to answer. */
    isQuiet,
    /** What the small card says then; the first steps stand in its place. */
    quiet: isQuiet && !welcomes ? quietDay(days) : null,
    /** No board is read yet. */
    isLoading: days.length === 0 && reads.some(({ state }) => state === "loading"),
    /** The one business whose first steps are all there is today. */
    welcomes,
  };
}
