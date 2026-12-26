import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const settingsAppearanceRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings/appearance",
  component: lazyPage(() => import("./pages/settings-appearance"), "AppearancePage"),
});
