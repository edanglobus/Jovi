import { createRoute, Navigate } from "@tanstack/react-router";
import { SETUP_PATH, setupSearch } from "../features/setup";
import { rootRoute } from "./root";

// Setup step 1 (B322) is the gate's, for a person with no business. This is for everyone else.
export const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SETUP_PATH,
  validateSearch: setupSearch,
  component: () => <Navigate to="/" replace />,
});
