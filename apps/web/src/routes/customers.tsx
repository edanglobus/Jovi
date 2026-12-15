import { createRoute } from "@tanstack/react-router";
import { CustomersPage } from "../features/customers";
import { shellRoute } from "./shell";

export const customersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/customers",
  component: CustomersPage,
});
