// HTTP side of customers (specs 2026-12-13-2115-customers-lookup, 2026-12-15-0059-customer-erase,
// 2026-12-15-0157-customer-history).
import {
  eraseCustomer as eraseCustomerRoute,
  getCustomer as getCustomerRoute,
  lookupCustomer as lookupCustomerRoute,
  searchCustomers as searchCustomersRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { eraseCustomer } from "../../application/erase-customer";
import type { getCustomer } from "../../application/get-customer";
import type { lookupCustomer } from "../../application/lookup-customer";
import type { searchCustomers } from "../../application/search-customers";

export interface CustomerRouteDeps {
  lookupCustomer: ReturnType<typeof lookupCustomer>;
  eraseCustomer: ReturnType<typeof eraseCustomer>;
  searchCustomers: ReturnType<typeof searchCustomers>;
  getCustomer: ReturnType<typeof getCustomer>;
}

export function mountCustomerRoutes(app: Hono<AppEnv>, deps: CustomerRouteDeps) {
  mountRoute(app, lookupCustomerRoute, ({ caller, body }) => {
    assertCan(caller, body.businessId, "customer.view");
    return deps.lookupCustomer(caller.userId, body.businessId, body.phone);
  });
  mountRoute(app, eraseCustomerRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "customer.erase");
    const result = await deps.eraseCustomer(caller.userId, body.businessId, params.customerId);
    if (result.ok) return result.value;
    switch (result.error) {
      case "customer_has_open_job":
        throw conflict(
          "customer_has_open_job",
          "This customer has an open job. Close or cancel it first",
        );
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
  mountRoute(app, searchCustomersRoute, async ({ caller, body }) => {
    // Across businesses the database keeps only those with customer.view, live; one named
    // business is checked here first (404 not a member, 403 no customer.view), without a query.
    if (body.businessId !== undefined) assertCan(caller, body.businessId, "customer.view");
    const result = await deps.searchCustomers(caller.userId, body);
    if (result.ok) return result.value;
    throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
  });
  mountRoute(app, getCustomerRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "customer.view");
    const customer = await deps.getCustomer(caller.userId, query.businessId, params.customerId);
    if (customer === null) throw notFound("not_found", "Not found");
    return { customer };
  });
}
