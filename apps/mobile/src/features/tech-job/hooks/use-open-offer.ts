// Opens the offer screen for a push button press (B361). The answer waits in pressHold, never in
// the route. Rules live in ../offer-press.ts.
import { type OfferPushAction, onPersonLeaves } from "@jovi/shared";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { sessionStore } from "../../auth";
import { createPressHold, type HeldPress, openOffers } from "../offer-press";

/** One per app run. A press held for one person never goes out as the next. */
export const pressHold = createPressHold(Date.now);
onPersonLeaves(sessionStore, pressHold.clear);

type Offer = Pick<HeldPress, "businessId" | "jobId">;

/** answer null: only show the offer. */
type OpenedOffer = Omit<HeldPress, "answer"> & { answer: OfferPushAction | null };

/** For the root layout; `signedIn`: the offer route exists now. The answer keeps its identity. */
export function useOpenOffer(signedIn: boolean) {
  const [next, setNext] = useState<Offer[]>([]);
  // `index` still has to send the person to Today: that would replace the offer.
  const pathname = usePathname();
  const starting = pathname === "/";
  const { businessId: shownBusinessId } = useGlobalSearchParams();
  useEffect(() => {
    if (next.length === 0 || (signedIn && starting)) return;
    setNext([]);
    if (!signedIn) return;
    openOffers(next, { pathname, businessId: shownBusinessId }, router);
  }, [next, signedIn, starting, pathname, shownBusinessId]);
  return useCallback(({ businessId, jobId, answer, sendUntil }: OpenedOffer) => {
    if (answer !== null) pressHold.put({ businessId, jobId, answer, sendUntil });
    setNext((offers) => [...offers, { businessId, jobId }]);
  }, []);
}
