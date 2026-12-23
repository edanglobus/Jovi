import { createRoute } from "@tanstack/react-router";
import { compareSearch } from "../features/insights";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const insightsCompareRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/compare",
  validateSearch: compareSearch,
  component: lazyPage(() => import("./pages/insights-compare"), "ComparePage"),
});
