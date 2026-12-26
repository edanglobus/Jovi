// The offers on a tech's Today: the read, about how far each is, and the answers. Rules live in
// ../offers-read.ts, ../tech-today.ts and ../today-offers.ts.
import { codeOf, isRefused, measureOfferDistance, type OfferView } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { api, refreshSession, sessionStore, useSignedIn } from "../../auth";
import { scheduleKey } from "../../my-schedule";
import { useAppActive } from "../../shell";
import type { MeasureMiles } from "../offer";
import { offersKey, offersOptions } from "../offers-read";
import { offerCards, offerMilesOptions, offersProblem } from "../tech-today";
import { createTodayOffers } from "../today-offers";
import { phoneZone } from "../when";
import { useLocation } from "./use-location";

const measureOf =
  ({ jobId, businessId }: OfferView): MeasureMiles =>
  (from) =>
    api.call(measureOfferDistance, { params: { jobId }, body: { businessId, from } });

/** `accepts` false: the person takes no jobs, so nothing is asked. */
export function useTodayOffers(accepts: boolean) {
  const client = useQueryClient();
  const userId = useSignedIn()?.userId ?? "";
  const view = { focused: useIsFocused(), appActive: useAppActive() };
  const options = offersOptions(api, userId, view);
  const read = useQuery({ ...options, enabled: accepts && options.enabled === true });
  const [answers] = useState(() =>
    createTodayOffers({
      call: api.call,
      refreshSession,
      session: sessionStore,
      now: Date.now,
      haptic: () => haptic("success"),
      reread: () => {
        void client.invalidateQueries({ queryKey: offersKey });
        void client.invalidateQueries({ queryKey: scheduleKey });
        // The offer's own page may still hold it as open.
        void client.invalidateQueries({ queryKey: ["offer"] });
      },
    }),
  );
  useEffect(() => answers.stop, [answers]);
  useSyncExternalStore(answers.subscribe, answers.version);
  // "Job taken" is news only until the person has been elsewhere.
  useFocusEffect(useCallback(() => answers.clearLine, [answers]));

  const held = isRefused(read.data) ? undefined : read.data?.offers;
  const shown = answers.shown(held ?? []);
  const location = useLocation();
  const miles = useQueries({
    queries: shown.map((offer) => ({
      ...offerMilesOptions(location.phoneFor(offer.businessId), measureOf, offer),
      // The answer is kept while Today is open, so none before the business says it is on (B802).
      enabled: location.isOn(offer.businessId),
    })),
    combine: (reads) => reads.map(({ data }) => data ?? null),
  });
  const cards = offerCards(shown, {
    now: new Date(read.dataUpdatedAt),
    timeZone: phoneZone().timeZone,
    miles: new Map(shown.map(({ jobId }, index) => [jobId, miles[index] ?? null])),
  });
  const errorCode = isRefused(read.data)
    ? read.data.refused
    : read.error && (codeOf(read.error) ?? "internal_error");
  return {
    /** Undefined while not read. */
    count: held ? shown.length : undefined,
    cards: shown.flatMap((offer, index) => {
      const card = cards[index];
      return card ? [{ ...card, offer, ...answers.view(offer) }] : [];
    }),
    /** Offers that show stay when a later read fails. */
    problem: held ? null : offersProblem(errorCode),
    line: answers.line(),
    accept: (offer: OfferView) => void answers.accept(offer),
    pass: (offer: OfferView) => void answers.pass(offer),
    refetch: () => void read.refetch(),
  };
}
