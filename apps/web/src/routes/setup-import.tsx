import { createRoute } from "@tanstack/react-router";
import { SETUP_IMPORT_PATH, setupSearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// Setup step 6 (B857): a bare page, as the design draws it (AuthGate still guards).
export const setupImportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_IMPORT_PATH,
  validateSearch: setupSearch,
  component: lazyPage(() => import("./pages/setup-import"), "SetupImportPage"),
});
