import { createRoute } from "@tanstack/react-router";
import { SETUP_TECHS_PATH, setupSearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// Setup step 4 (B472): a bare page, as the design draws it (AuthGate still guards).
export const setupTechsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_TECHS_PATH,
  validateSearch: setupSearch,
  component: lazyPage(() => import("./pages/setup-techs"), "SetupTechsPage"),
});
