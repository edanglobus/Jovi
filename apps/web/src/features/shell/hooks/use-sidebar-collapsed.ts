import { useState } from "react";
import { toggleCollapsed } from "../nav";
import { useNarrowWindow } from "./use-narrow-window";

/**
 * Whether the sidebar is collapsed (B402): closed on a narrow window and open on a wide one until
 * a press. Each side keeps its own last press, in memory only.
 */
export function useSidebarCollapsed() {
  const side = useNarrowWindow() ? "narrow" : "wide";
  const [pressed, setPressed] = useState<{ narrow?: boolean; wide?: boolean }>({});
  const collapsed = pressed[side] ?? side === "narrow";
  const keep = (next: boolean) => setPressed((all) => ({ ...all, [side]: next }));
  return {
    collapsed,
    toggle: () => keep(toggleCollapsed(collapsed)),
    /** An open menu can cover a narrow page, so picking an item closes it. */
    itemPicked: () => {
      if (side === "narrow") keep(true);
    },
  };
}
