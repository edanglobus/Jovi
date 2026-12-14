import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const insightsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/insights",
  component: () => <ComingSoonPage section="insights" />,
});
