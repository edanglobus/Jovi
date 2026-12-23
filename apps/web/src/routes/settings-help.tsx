import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const settingsHelpRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings/help",
  component: lazyPage(() => import("./pages/settings-help"), "HelpPage"),
});
