// Opens the drawer the URL asks for (B346), once the page is ready and once per URL.
import { useEffect, useState } from "react";
import type { MoneySearch } from "../url";

export type MoneyUrl = {
  search: MoneySearch;
  /** Goes to plain `/money`, in place of this URL. */
  onDrop: () => void;
};

/** `onOpened`: the person opened a drawer, so a URL still waiting must not take its place.
 * `onClosed`: drops the URL's values, so nothing opens again. */
export function useUrlDrawer(
  url: MoneyUrl | undefined,
  page: {
    businessId: string | null;
    ready: boolean;
    onQuestions: () => void;
    onSettle: (techId: string) => void;
    onTech: (techId: string) => void;
  },
): { onOpened: () => void; onClosed: () => void } {
  const { business, settle, tech, questions } = url?.search ?? {};
  const asked = settle ?? tech ?? questions ?? null;
  const [handled, setHandled] = useState<string | null>(null);
  useEffect(() => {
    if (asked === handled || (asked !== null && !page.ready)) return;
    // Handled even when nothing opens (an even tech): a later read must not open it by surprise.
    setHandled(asked);
    // A link made for another business opens nothing here.
    if (business && business !== page.businessId) return;
    if (settle) page.onSettle(settle);
    else if (tech) page.onTech(tech);
    else if (questions) page.onQuestions();
  }, [asked, handled, page, business, settle, tech, questions]);
  return {
    onOpened: () => setHandled(asked),
    onClosed: () => {
      if (asked !== null) url?.onDrop();
    },
  };
}
