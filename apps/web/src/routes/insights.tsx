import { createRoute } from "@tanstack/react-router";
import { InsightsPage } from "../features/insights";
import { shellRoute } from "./shell";

export const insightsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights",
  component: InsightsPage,
});
