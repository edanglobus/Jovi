import { createRoute } from "@tanstack/react-router";
import { ComparePage, compareSearch } from "../features/insights";
import { shellRoute } from "./shell";

export const insightsCompareRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/compare",
  validateSearch: compareSearch,
  component: ComparePage,
});
