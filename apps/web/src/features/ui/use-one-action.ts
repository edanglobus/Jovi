// The actions of a page that writes (B334, B336, B562): one runs at a time, never offline, and a late
// answer stops once the page shows another job or business, or the person left.
import { codeOf } from "@jovi/shared";
import { useEffect, useRef, useState } from "react";

type Action = () => Promise<void>;

export function useOneAction({
  online,
  onStart,
  onError,
}: {
  online: boolean;
  onStart: () => void;
  onError: (code: string | null, action: Action) => Promise<void> | void;
}) {
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  async function run(action: Action) {
    if (running.current || !online) return;
    running.current = true;
    setBusy(true);
    onStart();
    try {
      await action();
    } catch (error) {
      if (alive.current) await onError(codeOf(error), action);
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  // Try again runs the action of the draw it is pressed in, with what is typed and online then.
  const latest = useRef(run);
  latest.current = run;

  return {
    busy,
    isRunning: () => running.current,
    /** False once a late answer must show nothing. */
    isAlive: () => alive.current,
    run: (action: Action) => void run(action),
    runAgain: (action: Action) => void latest.current(action),
  };
}
