import { createRoute } from "@tanstack/react-router";
import { MoneyPage } from "../features/money";
import { shellRoute } from "./shell";

export const moneyRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/money",
  component: MoneyPage,
});
