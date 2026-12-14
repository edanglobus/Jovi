import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AuthGate } from "../features/auth";

export const rootRoute = createRootRoute({
  component: () => (
    <AuthGate>
      <Outlet />
    </AuthGate>
  ),
});
