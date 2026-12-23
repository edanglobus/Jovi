import { createRoute } from "@tanstack/react-router";
import { customersSearch } from "../features/customers";
import { lazyPage } from "../lazy-page";
import { shellRoute } from "./shell";

export const customersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/customers",
  validateSearch: customersSearch,
  component: lazyPage(() => import("./pages/customers"), "CustomersPage"),
});
