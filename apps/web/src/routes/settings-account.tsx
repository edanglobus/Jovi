import { createRoute } from "@tanstack/react-router";
import { AccountPage } from "../features/settings";
import { shellRoute } from "./shell";

export const settingsAccountRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/settings/account",
  component: AccountPage,
});
