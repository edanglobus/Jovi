import { createRoute } from "@tanstack/react-router";
import { moneySearch } from "../features/money";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const moneyRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/money",
  validateSearch: moneySearch,
  component: lazyPage(() => import("./pages/money"), "MoneyPage"),
});
