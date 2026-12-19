import { createRoute } from "@tanstack/react-router";
import { CREATE_ACCOUNT_PATH, CreateAccountPage } from "../features/auth";
import { rootRoute } from "./root";

export const createAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: CREATE_ACCOUNT_PATH,
  component: CreateAccountPage,
});
