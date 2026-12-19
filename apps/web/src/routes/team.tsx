import { createRoute } from "@tanstack/react-router";
import { TeamPage } from "../features/team";
import { shellRoute } from "./shell";

export const teamRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/team",
  component: TeamPage,
});
