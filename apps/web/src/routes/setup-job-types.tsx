import { createRoute } from "@tanstack/react-router";
import { SETUP_JOB_TYPES_PATH, setupSearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

// Setup step 2 (B285) sits in the shell, as the design draws it.
export const setupJobTypesRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: SETUP_JOB_TYPES_PATH,
  validateSearch: setupSearch,
  component: lazyPage(() => import("./pages/setup-job-types"), "SetupJobTypesPage"),
});
