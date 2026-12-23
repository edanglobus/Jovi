import { useEffect, useRef, useState } from "react";

/** Puts the focus on a form field after the next draw (the field may be new). */
export function useFieldFocus() {
  const root = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState<{ field: string } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    root.current?.querySelector<HTMLElement>(`[data-field="${wanted.field}"]`)?.focus();
  }, [wanted]);
  return { root, focusOn: (field: string) => setWanted({ field }) };
}
