import { createRoute } from "@tanstack/react-router";
import { MoneyPage, moneySearch } from "../features/money";
import { shellRoute } from "./shell";

export const moneyRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/money",
  validateSearch: moneySearch,
  component: MoneyPage,
});
