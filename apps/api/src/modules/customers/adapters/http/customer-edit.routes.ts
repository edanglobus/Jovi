// HTTP side of editing a customer (B503). Spec: agent-os/specs/2026-12-23-0651-calendar-customers
import { editCustomer as editCustomerRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { editCustomer } from "../../application/edit-customer";

export interface CustomerEditRouteDeps {
  editCustomer: ReturnType<typeof editCustomer>;
}

export function mountCustomerEditRoutes(app: Hono<AppEnv>, deps: CustomerEditRouteDeps) {
  mountRoute(app, editCustomerRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "customer.edit");
    // The answer is the whole customer, and the 409 tells that a phone is known.
    assertCan(caller, body.businessId, "customer.view");
    const result = await deps.editCustomer(caller.userId, params.customerId, body);
    if (result.ok) return result.value;
    switch (result.error) {
      case "phone_taken":
        throw conflict("customer_phone_taken", "Another customer already has this phone");
      case "not_found":
        throw notFound("not_found", "Not found");
    }
  });
}
