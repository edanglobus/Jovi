// Module: customers. Customers, addresses and history. Publishes: CustomerCreated.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createCustomersRepo } from "./adapters/db/customers.repo";
import { mountCustomerRoutes } from "./adapters/http/customers.routes";
import { lookupCustomer } from "./application/lookup-customer";

export { mountCustomerRoutes };

export function createCustomersModule(deps: { db: Db }) {
  return { lookupCustomer: lookupCustomer({ customers: createCustomersRepo(deps.db) }) };
}
