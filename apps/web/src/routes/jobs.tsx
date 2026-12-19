import { createRoute } from "@tanstack/react-router";
import { JobsPage, jobsSearch } from "../features/jobs";
import { shellRoute } from "./shell";

export const jobsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/jobs",
  // B266: a This month drill (/jobs?month=2026-11&payment=cash); a wrong one is dropped whole.
  validateSearch: jobsSearch,
  component: JobsPage,
});
