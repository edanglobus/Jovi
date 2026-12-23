import { createRoute } from "@tanstack/react-router";
import { archiveSearch } from "../features/insights";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const insightsHistoryRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/history",
  validateSearch: archiveSearch,
  component: lazyPage(() => import("./pages/insights-history"), "ArchivePage"),
});
