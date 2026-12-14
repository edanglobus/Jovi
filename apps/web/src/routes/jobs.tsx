import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const jobsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/jobs",
  component: () => <ComingSoonPage section="jobs" />,
});
