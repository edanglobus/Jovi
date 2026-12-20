import { createRoute } from "@tanstack/react-router";
import { SettingsPage } from "../features/settings";
import { shellRoute } from "./shell";

export const settingsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings",
  component: SettingsPage,
});
