import { JOIN_PATH } from "@jovi/shared";
import { createRoute } from "@tanstack/react-router";
import { JoinPage } from "../features/join";
import { rootRoute } from "./root";

// The page an invite link opens (B478): bare, and open to anyone.
export const joinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: JOIN_PATH,
  component: JoinPage,
});
