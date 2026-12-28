// The offers side by side on Today in the new look (B900): the read, how far each is, and the answers. Rules live in
// ../offers-read.ts, ../offer-rail.ts and ../offer-look.ts.
import {
  codeOf,
  isRefused,
  type MySchedule,
  measureOfferDistance,
  type OfferView,
} from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, deviceStorage, refreshSession, sessionStore, useSignedIn } from "../../auth";
import { scheduleKey } from "../../my-schedule";
import { onAccountWipe, useAppActive } from "../../shell";
import type { SavedAction } from "../close-outbox";
import { busyTimes, offerLook, zoneIn } from "../offer-look";
import { createOfferRail, forgetKeptNos } from "../offer-rail";
import { offersKey, offersOptions } from "../offers-read";
import { offerMilesOptions, offersProblem } from "../tech-today";
import { phoneZone } from "../when";
import { phoneLocation } from "./phone-location";

// At module load, as the other things kept for a person: a deleted account leaves nothing (B324).
onAccountWipe((userId) => forgetKeptNos(deviceStorage, userId));

const measureOf =
  ({ jobId, businessId }: OfferView) =>
  (from: { lat: number; lng: number }) =>
    api.call(measureOfferDistance, { params: { jobId }, body: { businessId, from } });

/**
 * `accepts` false: the person takes no jobs, so nothing is asked. `schedule`, `saved`: when they have a job. `off`: the
 * businesses they take no jobs from now, whose offers don't show.
 */
export function useOfferRail(
  accepts: boolean,
  {
    schedule,
    saved,
    off,
  }: { schedule: MySchedule | undefined; saved: readonly SavedAction[]; off: readonly string[] },
) {
  const client = useQueryClient();
  const userId = useSignedIn()?.userId ?? "";
  const view = { focused: useIsFocused(), appActive: useAppActive() };
  const options = offersOptions(api, userId, view);
  const read = useQuery({ ...options, enabled: accepts && options.enabled === true });
  const zoneOf = zoneIn(schedule, phoneZone().timeZone);
  const zoneNow = useRef(zoneOf);
  zoneNow.current = zoneOf;
  const [rail] = useState(() =>
    createOfferRail({
      call: api.call,
      refreshSession,
      session: sessionStore,
      userId,
      now: Date.now,
      haptic: () => haptic("success"),
      reread: () => {
        void client.invalidateQueries({ queryKey: offersKey });
        void client.invalidateQueries({ queryKey: scheduleKey });
        // The offer's own page may still hold it as open.
        void client.invalidateQueries({ queryKey: ["offer"] });
      },
      zoneOf: (offer) => zoneNow.current(offer),
      storage: deviceStorage,
    }),
  );
  useEffect(() => rail.stop, [rail]);
  useSyncExternalStore(rail.subscribe, rail.version);

  const isRefusedNow = isRefused(read.data);
  const offers = isRefused(read.data) ? undefined : read.data?.offers;
  const { dataUpdatedAt: readAt } = read;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the same list read again counts too.
  useEffect(() => {
    if (offers) rail.see(offers);
  }, [offers, readAt, rail]);

  const cards = isRefusedNow
    ? []
    : rail.shown().filter(({ offer }) => !off.includes(offer.businessId));
  const miles = useQueries({
    queries: cards.map(({ offer }) => offerMilesOptions(phoneLocation, measureOf, offer)),
    combine: (reads) => reads.map(({ data }) => data ?? null),
  });
  const busy = busyTimes(schedule, saved);
  const errorCode = isRefused(read.data)
    ? read.data.refused
    : read.error && (codeOf(read.error) ?? "internal_error");
  return {
    /** Undefined while not read. */
    count: rail.isRead() ? cards.length : undefined,
    cards: cards.map((card, index) => ({
      ...card,
      look: offerLook(card.offer, {
        now: new Date(readAt),
        timeZone: zoneOf(card.offer),
        miles: miles[index] ?? null,
        busy,
      }),
    })),
    /** Offers that show stay when a later read fails. */
    problem: offers ? null : offersProblem(errorCode),
    refetch: () => void read.refetch(),
    rail,
  };
}
