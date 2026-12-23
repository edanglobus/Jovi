import { createRoute } from "@tanstack/react-router";
import { insightsSearch } from "../features/insights";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const insightsTechRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/techs/$techId",
  validateSearch: insightsSearch,
  component: lazyPage(() => import("./pages/insights-tech"), "TechPage"),
});
