import { createRoute } from "@tanstack/react-router";
import { LOG_IN_PATH, LogInPage } from "../features/auth";
import { rootRoute } from "./root";

export const logInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: LOG_IN_PATH,
  component: LogInPage,
});
