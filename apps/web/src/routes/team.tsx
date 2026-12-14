import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const teamRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/team",
  component: () => <ComingSoonPage section="team" />,
});
