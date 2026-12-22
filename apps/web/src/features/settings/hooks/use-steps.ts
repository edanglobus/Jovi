import { useEffect, useReducer } from "react";

/** The state of shared steps, drawn again on each change; `tickMs` also redraws on a timer (a wait
 * counting down). */
export function useSteps<S>(
  steps: { state: () => S; subscribe: (listener: () => void) => () => void },
  tickMs?: number,
): S {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => steps.subscribe(redraw), [steps]);
  useEffect(() => {
    if (!tickMs) return;
    const timer = setInterval(redraw, tickMs);
    return () => clearInterval(timer);
  }, [tickMs]);
  return steps.state();
}
