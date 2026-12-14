import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const settingsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings",
  component: () => <ComingSoonPage section="settings" />,
});
