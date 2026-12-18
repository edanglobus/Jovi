import { createRoute } from "@tanstack/react-router";
import { InsightsPage, insightsSearch } from "../features/insights";
import { shellRoute } from "./shell";

export const insightsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights",
  validateSearch: insightsSearch,
  component: InsightsPage,
});
