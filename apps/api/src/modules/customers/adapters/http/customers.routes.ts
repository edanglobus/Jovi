// HTTP side of customers (spec 2026-12-13-2115-customers-lookup).
import { lookupCustomer as lookupCustomerRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { lookupCustomer } from "../../application/lookup-customer";

export interface CustomerRouteDeps {
  lookupCustomer: ReturnType<typeof lookupCustomer>;
}

export function mountCustomerRoutes(app: Hono<AppEnv>, deps: CustomerRouteDeps) {
  mountRoute(app, lookupCustomerRoute, ({ caller, body }) => {
    assertCan(caller, body.businessId, "customer.view");
    return deps.lookupCustomer(caller.userId, body.businessId, body.phone);
  });
}
