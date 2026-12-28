// Which look the parts of a Drawer have (B905): the new one is gray cards under small titles. The Drawer
// says it once (`isGrouped`), so what a feature draws inside is the same in both looks until B920.
import { createContext, useContext } from "react";

const Grouped = createContext(false);

export const GroupedDrawer = Grouped.Provider;
export const useIsGrouped = () => useContext(Grouped);

/** A gray card in the panel; with nothing in it, it is not seen. */
export const DRAWER_CARD = "rounded-sheet bg-bg-hover px-4 py-3.5 empty:hidden";
