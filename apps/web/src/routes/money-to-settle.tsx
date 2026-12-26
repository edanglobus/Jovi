import { createRoute } from "@tanstack/react-router";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const moneyToSettleRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/money/to-settle",
  component: lazyPage(() => import("./pages/money-to-settle"), "JobsToSettlePage"),
});
