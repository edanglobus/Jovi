import { createRoute } from "@tanstack/react-router";
import { ComingSoonPage } from "../features/shell";
import { shellRoute } from "./shell";

export const customersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/customers",
  component: () => <ComingSoonPage section="customers" />,
});
