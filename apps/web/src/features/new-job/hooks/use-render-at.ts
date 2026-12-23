import { waitUntil } from "@jovi/shared";
import { useEffect, useState } from "react";

/** Renders the owner again when this UTC time comes, so what it says of the clock is not old. */
export function useRenderAt(time: string | null): void {
  const [woken, setWoken] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a far time needs one more wait after each wake
  useEffect(() => {
    const wait = waitUntil(time, new Date());
    if (wait === null) return;
    const timer = setTimeout(() => setWoken((count) => count + 1), wait);
    return () => clearTimeout(timer);
  }, [time, woken]);
}
