// The month of Insights, one tech's page and the customers page (B465): held in the URL search, picked from
// the header's menu, and dropped when the business changes.
import { monthChoices } from "@jovi/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { insightsSearch } from "../insights";
import { monthSteps } from "../owner";

/**
 * A new business starts clean: menu shut, no month, and never on the first one's tech. Compares the
 * last id that was not none, so the first id and a brief none (A, none, A) keep the URL (B212, B216).
 * `path` is the page a new business lands on; `techId` is of a tech's page.
 */
export function useUrlMonth(
  businessId: string | null,
  path: "/insights" | "/insights/customers",
  techId: string | null = null,
) {
  const navigate = useNavigate();
  // The month from the URL search (B189); null: the business's current month, as the API answers.
  const urlMonth =
    insightsSearch(useSearch({ strict: false }) as Record<string, unknown>).month ?? null;
  const [menuOpen, setMenuOpen] = useState(false);
  // A's month or tech is in the URL, dropped for the new business until the URL change lands (B212).
  const [leaving, setLeaving] = useState(false);
  const [shownBusiness, setShownBusiness] = useState(businessId);
  const isOfOne = urlMonth !== null || techId !== null;
  if (businessId !== null && shownBusiness !== businessId) {
    setShownBusiness(businessId);
    if (shownBusiness !== null) {
      setMenuOpen(false);
      if (isOfOne) setLeaving(true);
    }
  }
  if (leaving && !isOfOne) setLeaving(false);
  // Replace: A's month under B is not a page the owner chose, so Back skips it.
  useEffect(() => {
    if (leaving) void navigate({ to: path, search: {}, replace: true });
  }, [leaving, navigate, path]);
  /** A pick: menu shut, the picked month is the owner's choice. */
  const pick = (month: string) => {
    setMenuOpen(false);
    setLeaving(false);
    const search = { month };
    if (techId === null) void navigate({ to: path, search });
    else void navigate({ to: "/insights/techs/$techId", params: { techId }, search });
  };
  return {
    leaving,
    // Counts as none in render, so B is never asked with A's month.
    picked: leaving ? null : urlMonth,
    pick,
    /** The header's month menu; `current`: the business's month today, where the choices start. */
    menu: (shown: string | null, current: string | undefined) => {
      const choices = current ? monthChoices(current) : [];
      return {
        shown,
        choices,
        ...monthSteps(shown, choices),
        open: menuOpen,
        onOpen: (open: boolean) => setMenuOpen(open),
        onPick: pick,
      };
    },
  };
}

export type ShownMonth = ReturnType<ReturnType<typeof useUrlMonth>["menu"]>;
