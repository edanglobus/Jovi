// Reads Accept and Can't on the offer push (B361). Mounted once, in the root layout: a press can
// arrive signed out. Rules live in ../offer-press.ts. `open` must keep its identity.
import { useEffect } from "react";
import { AppState } from "react-native";
import { sessionStore } from "../../auth";
import { createOfferPresses, type PressedOffer } from "../offer-press";
import { pushDevice } from "./use-phone-permission";

const front = {
  isActive: () => AppState.currentState === "active",
  subscribe: (listener: () => void) => {
    const onState = AppState.addEventListener("change", listener);
    return () => onState.remove();
  },
};

export function useOfferPresses(open: (offer: PressedOffer) => void) {
  useEffect(
    () =>
      createOfferPresses({
        device: pushDevice,
        session: sessionStore,
        front,
        now: Date.now,
        open,
      }).start(),
    [open],
  );
}
