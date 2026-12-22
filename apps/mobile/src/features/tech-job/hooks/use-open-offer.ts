// Opens the offer screen for a push button press (B361). The answer waits in pressHold, never in
// the route. Rules live in ../offer-press.ts.
import { type OfferPushAction, onPersonLeaves } from "@jovi/shared";
import { router, usePathname } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { sessionStore } from "../../auth";
import { createPressHold } from "../offer-press";
import { offerRoute } from "../routes";

/** One per app run. A press held for one person never goes out as the next. */
export const pressHold = createPressHold();
onPersonLeaves(sessionStore, pressHold.clear);

interface Offer {
  businessId: string;
  jobId: string;
}

/** For the root layout; `signedIn`: the offer route exists now. The answer keeps its identity. */
export function useOpenOffer(signedIn: boolean) {
  const [next, setNext] = useState<Offer[]>([]);
  // `index` still has to send the person to Today: that would replace the offer.
  const starting = usePathname() === "/";
  useEffect(() => {
    if (next.length === 0 || (signedIn && starting)) return;
    setNext([]);
    if (!signedIn) return;
    for (const { businessId, jobId } of next) router.push(offerRoute(businessId, jobId));
  }, [next, signedIn, starting]);
  return useCallback(
    ({ businessId, jobId, answer }: Offer & { answer: OfferPushAction | null }) => {
      if (answer !== null) pressHold.put({ businessId, jobId, answer });
      setNext((offers) => [...offers, { businessId, jobId }]);
    },
    [],
  );
}
