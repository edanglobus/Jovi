import { JOIN_PATH } from "@jovi/shared";
import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { rootRoute } from "./root";

// The page an invite link opens (B478): bare, and open to anyone.
export const joinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: JOIN_PATH,
  component: lazyPage(() => import("./pages/join"), "JoinPage"),
});
