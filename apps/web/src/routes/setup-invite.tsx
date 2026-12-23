import { createRoute } from "@tanstack/react-router";
import { SETUP_INVITE_PATH, setupSearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// Setup step 3 (B290): a bare card under the root, as the design draws it (AuthGate still guards).
export const setupInviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_INVITE_PATH,
  validateSearch: setupSearch,
  component: lazyPage(() => import("./pages/setup-invite"), "SetupInvitePage"),
});
