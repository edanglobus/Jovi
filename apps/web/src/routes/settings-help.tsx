import { createRoute } from "@tanstack/react-router";
import { HelpPage } from "../features/settings";
import { shellRoute } from "./shell";

export const settingsHelpRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings/help",
  component: HelpPage,
});
