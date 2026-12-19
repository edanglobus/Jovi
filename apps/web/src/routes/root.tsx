import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AuthGate } from "../features/auth";
import { SetUpBusinessPage } from "../features/setup";

export const rootRoute = createRootRoute({
  component: () => (
    <AuthGate setUp={<SetUpBusinessPage />}>
      <Outlet />
    </AuthGate>
  ),
});
