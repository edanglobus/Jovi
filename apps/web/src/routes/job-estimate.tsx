import { createRoute } from "@tanstack/react-router";
import { EstimatePage } from "../features/estimates";
import { shellRoute } from "./shell";

export const jobEstimateRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/jobs/$jobId/estimate",
  component: EstimatePage,
});
