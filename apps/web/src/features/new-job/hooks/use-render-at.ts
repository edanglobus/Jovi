import { useEffect, useState } from "react";

/** The longest a browser timer can wait; a longer one fires at once. */
const MAX_WAIT_MS = 2 ** 31 - 1;

/** Renders the owner again when this UTC time comes, so what it says of the clock is not old. */
export function useRenderAt(time: string | null): void {
  const [woken, setWoken] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a far time needs one more wait after each wake
  useEffect(() => {
    const wait = time === null ? 0 : Date.parse(time) - Date.now();
    if (!(wait > 0)) return;
    const timer = setTimeout(() => setWoken((count) => count + 1), Math.min(wait, MAX_WAIT_MS));
    return () => clearTimeout(timer);
  }, [time, woken]);
}
