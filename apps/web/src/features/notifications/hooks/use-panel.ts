// The bell's panel is not in the web's first load (B959, scripts/web-bundle.mjs): it comes right after the page, so it is
// there before anyone presses the bell.
import { type ComponentType, useEffect, useState } from "react";
import type { NotificationsPanelProps } from "../components/NotificationsPanel";

type Panel = ComponentType<NotificationsPanelProps>;
let loaded: Panel | null = null;

export const loadPanel = async () => {
  loaded ??= (await import("../components/NotificationsPanel")).NotificationsPanel;
};

/** null until it is there. A file that can't load (no connection) is asked for again with the next press. */
export function usePanel(isOpen: boolean): Panel | null {
  const [panel, setPanel] = useState<{ Panel: Panel } | null>(loaded && { Panel: loaded });
  // `isOpen`: a press asks again when the first try failed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    if (panel) return;
    let isHere = true;
    loadPanel().then(
      () => isHere && loaded && setPanel({ Panel: loaded }),
      () => undefined,
    );
    return () => {
      isHere = false;
    };
  }, [isOpen, panel]);
  return panel?.Panel ?? null;
}
