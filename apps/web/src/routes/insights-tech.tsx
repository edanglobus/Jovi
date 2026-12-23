import { createRoute } from "@tanstack/react-router";
import { insightsSearch, TechPage } from "../features/insights";
import { shellRoute } from "./shell";

export const insightsTechRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/techs/$techId",
  validateSearch: insightsSearch,
  component: TechPage,
});
