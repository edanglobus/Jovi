import type { TitleInScroll } from "@jovi/ui";
import { createContext, type ReactNode, useContext } from "react";

interface TabHead {
  /** The tab's title and what is under it on every tab. First in the list, 16 px from its sides. */
  head: ReactNode;
  onScroll: TitleInScroll["onScroll"] | undefined;
  /** What the list keeps free at its end. */
  endRoom: number;
}

export const TabHeadContext = createContext<TabHead>({
  head: null,
  onScroll: undefined,
  endRoom: 0,
});

/** For a list that is a tab's whole content and scrolls itself. */
export const useTabHead = () => useContext(TabHeadContext);
