import { useEffect, useReducer } from "react";

/** A plain .ts form's view, drawn again on each change; `tickMs` also redraws on a timer
 * (a resend wait counting down). */
export function useFormView<V>(
  form: { view: () => V; subscribe: (listener: () => void) => () => void },
  tickMs?: number,
): V {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => form.subscribe(redraw), [form]);
  useEffect(() => {
    if (!tickMs) return;
    const timer = setInterval(redraw, tickMs);
    return () => clearInterval(timer);
  }, [tickMs]);
  return form.view();
}
