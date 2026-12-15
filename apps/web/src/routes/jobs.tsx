import { createRoute } from "@tanstack/react-router";
import { JobsPage } from "../features/jobs";
import { shellRoute } from "./shell";

export const jobsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/jobs",
  component: JobsPage,
});
