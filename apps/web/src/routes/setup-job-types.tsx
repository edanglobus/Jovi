import { createRoute } from "@tanstack/react-router";
import { SETUP_JOB_TYPES_PATH, setupSearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// Setup step 3 (B285, B322): a bare page, as the design draws it (AuthGate still guards).
export const setupJobTypesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_JOB_TYPES_PATH,
  validateSearch: setupSearch,
  component: lazyPage(() => import("./pages/setup-job-types"), "SetupJobTypesPage"),
});
