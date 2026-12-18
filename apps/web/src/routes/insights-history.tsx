import { createRoute } from "@tanstack/react-router";
import { ArchivePage, archiveSearch } from "../features/insights";
import { shellRoute } from "./shell";

export const insightsHistoryRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/history",
  validateSearch: archiveSearch,
  component: ArchivePage,
});
