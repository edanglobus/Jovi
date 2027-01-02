// Module: customers. Customers, addresses and history. Publishes no events yet.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createCustomerFiltersRepo } from "./adapters/db/customer-filters.repo";
import { createCustomersRepo, customerRow } from "./adapters/db/customers.repo";
import { mountCustomerEditRoutes } from "./adapters/http/customer-edit.routes";
import { mountCustomerFilterRoutes } from "./adapters/http/customer-filters.routes";
import { mountCustomerRoutes } from "./adapters/http/customers.routes";
import { editCustomer } from "./application/edit-customer";
import { eraseCustomer } from "./application/erase-customer";
import { getCustomer } from "./application/get-customer";
import { lookupCustomer } from "./application/lookup-customer";
import { searchCustomers } from "./application/search-customers";

export { customerRow, mountCustomerEditRoutes, mountCustomerFilterRoutes, mountCustomerRoutes };

export function createCustomersModule(deps: { db: Db }) {
  const customers = createCustomersRepo(deps.db);
  return {
    lookupCustomer: lookupCustomer({ customers }),
    eraseCustomer: eraseCustomer({ customers }),
    searchCustomers: searchCustomers({ customers }),
    getCustomer: getCustomer({ customers }),
    editCustomer: editCustomer({ customers }),
    customerFilters: createCustomerFiltersRepo(deps.db),
  };
}
