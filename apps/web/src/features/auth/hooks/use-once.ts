import { useRef, useState } from "react";

/** Runs one piece of work at a time: a second press while one runs is dropped. */
export function useOnce() {
  const [busy, setBusy] = useState(false);
  // A ref, so a second press before the next render is refused too.
  const inFlight = useRef(false);
  async function once(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, once };
}
