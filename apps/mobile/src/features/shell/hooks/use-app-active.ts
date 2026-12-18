// True while the app is in front. TanStack Query's own focus check listens for a web page's
// visibility, which a phone app doesn't have. Board, calendar and My schedule read it.
import { useEffect, useState } from "react";
import { AppState } from "react-native";

export function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => listener.remove();
  }, []);
  return active;
}
