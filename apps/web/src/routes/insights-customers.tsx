import { createRoute } from "@tanstack/react-router";
import { insightsSearch } from "../features/insights";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const insightsCustomersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights/customers",
  validateSearch: insightsSearch,
  component: lazyPage(() => import("./pages/insights-customers"), "ReturningCustomersPage"),
});
