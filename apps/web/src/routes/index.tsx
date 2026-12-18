import { createRoute } from "@tanstack/react-router";
import { DashboardPage } from "../features/dashboard";
import { shellRoute } from "./shell";

export const indexRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/",
  component: DashboardPage,
});
