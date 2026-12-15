// HTTP side of customers (specs 2026-12-13-2115-customers-lookup, 2026-12-15-0059-customer-erase).
import {
  eraseCustomer as eraseCustomerRoute,
  lookupCustomer as lookupCustomerRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { eraseCustomer } from "../../application/erase-customer";
import type { lookupCustomer } from "../../application/lookup-customer";

export interface CustomerRouteDeps {
  lookupCustomer: ReturnType<typeof lookupCustomer>;
  eraseCustomer: ReturnType<typeof eraseCustomer>;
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
}
