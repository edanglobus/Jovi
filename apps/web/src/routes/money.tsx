import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const moneyRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/money",
  component: () => <ComingSoonPage section="money" />,
});
