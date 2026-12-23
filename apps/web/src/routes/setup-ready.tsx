import { createRoute } from "@tanstack/react-router";
import { SETUP_READY_PATH, setupReadySearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// What was set up (B472): a bare page, as the design draws it (AuthGate still guards).
export const setupReadyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_READY_PATH,
  validateSearch: setupReadySearch,
  component: lazyPage(() => import("./pages/setup-ready"), "SetupReadyPage"),
});
