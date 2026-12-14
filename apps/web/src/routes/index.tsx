import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const indexRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/",
  component: () => <ComingSoonPage section="dashboard" />,
});
