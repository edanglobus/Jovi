import { createRoute } from "@tanstack/react-router";
import { SETUP_BUSINESS_PATH, setupBusinessSearch } from "../features/setup";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// Setup step 2 (B322) of a business that is there. With no business the gate shows it.
export const setupBusinessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_BUSINESS_PATH,
  validateSearch: setupBusinessSearch,
  component: lazyPage(() => import("./pages/setup-business"), "SetupBusinessPage"),
});
