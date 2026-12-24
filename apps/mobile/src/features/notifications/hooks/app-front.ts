// Whether the app is in front, for the readers of push presses and taps (B361, B389).
import { AppState } from "react-native";

export const appFront = {
  isActive: () => AppState.currentState === "active",
  subscribe: (listener: () => void) => {
    const onState = AppState.addEventListener("change", listener);
    return () => onState.remove();
  },
};
