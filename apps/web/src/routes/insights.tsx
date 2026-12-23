import { createRoute } from "@tanstack/react-router";
import { insightsSearch } from "../features/insights";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const insightsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights",
  validateSearch: insightsSearch,
  component: lazyPage(() => import("./pages/insights"), "InsightsPage"),
});
