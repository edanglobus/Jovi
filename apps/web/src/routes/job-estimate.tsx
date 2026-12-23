import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const jobEstimateRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/jobs/$jobId/estimate",
  component: lazyPage(() => import("./pages/job-estimate"), "EstimatePage"),
});
