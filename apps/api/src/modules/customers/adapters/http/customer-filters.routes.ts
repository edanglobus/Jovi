// What the customers list can be filtered by, and the mixes a person keeps (B1002).
// Spec: agent-os/specs/2027-01-02-0010-customer-filters
import {
  listCustomerFilterChoices,
  listSavedCustomerFilters,
  MAX_SAVED_FILTERS,
  saveCustomerFilters,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { CustomerFiltersRepo } from "../../application/ports";

// No use case between: the database keeps every rule, and nothing is decided here.
export function mountCustomerFilterRoutes(
  app: Hono<AppEnv>,
  { customerFilters }: { customerFilters: CustomerFiltersRepo },
) {
  mountRoute(app, listCustomerFilterChoices, ({ caller, query }) => {
    if (query.businessId !== undefined) assertCan(caller, query.businessId, "customer.view");
    return customerFilters.choices(caller.userId, query.businessId ?? null);
  });
  mountRoute(app, listSavedCustomerFilters, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "customer.view");
    const savedFilters = await customerFilters.listSaved(caller.userId, query.businessId);
    if (savedFilters === null) throw notFound("not_found", "Not found");
    return { savedFilters };
  });
  mountRoute(app, saveCustomerFilters, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "customer.view");
    const saved = await customerFilters.save(caller.userId, body);
    if (saved.outcome === "ok") return { savedFilter: saved.savedFilter };
    if (saved.outcome === "not_found") throw notFound("not_found", "Not found");
    throw new AppError({
      kind: "unprocessable",
      code: "too_many_saved_filters",
      message: `You keep ${MAX_SAVED_FILTERS} filters already. Keep these under one of their names`,
    });
  });
}
