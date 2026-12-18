import { createRoute } from "@tanstack/react-router";
import { CustomersPage, customersSearch } from "../features/customers";
import { shellRoute } from "./shell";

export const customersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/customers",
  validateSearch: customersSearch,
  component: CustomersPage,
});
