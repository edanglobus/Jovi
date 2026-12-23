import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const teamRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/team",
  component: lazyPage(() => import("./pages/team"), "TeamPage"),
});
