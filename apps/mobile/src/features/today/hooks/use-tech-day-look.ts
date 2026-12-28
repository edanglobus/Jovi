// What a tech's Today in the new look reads (B900): the day, the offers, the switches and what they earned. The same
// reads as today's page.
import { businessClock, firstNameOf } from "@jovi/shared";
import { useOffline, type useSignedIn } from "../../auth";
import { useEarnedToday } from "../../insights";
import { useMyName } from "../../me";
import { hasScheduleRow } from "../../my-schedule";
import { acceptsJobs, techDay, useTechDay, useWaitingJobs } from "../../tech-job";
import { shownParts } from "../today";
import { useOffers } from "./use-offers";

export function useTechDayLook({ businesses }: NonNullable<ReturnType<typeof useSignedIn>>) {
  const tech = useTechDay(hasScheduleRow(businesses));
  const accepts = acceptsJobs(businesses);
  const now = new Date();
  const earned = useEarnedToday(hasScheduleRow(businesses), now);
  const name = firstNameOf(useMyName()) || null;
  const waiting = useWaitingJobs();
  const day = tech.read && techDay(tech.read, { earned, name, waiting });
  const { offers, switches } = useOffers(accepts, tech, day?.isQuiet === true);
  const isOffline = useOffline();
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const zone = tech.schedule?.businesses[0]?.timeZone ?? timeZone;
  return {
    tech,
    day,
    name,
    accepts,
    offers,
    switches,
    timeZone,
    shown: shownParts({ offers, tech, boards: [], isOffline }),
    /** The business's day, never the phone's: it ends at 00:00 there. */
    today: businessClock(now, zone).day,
    /** Nothing left to do and nothing to answer. */
    isQuiet: day?.isQuiet === true && !isOffline && (!accepts || offers.count === 0),
  };
}
