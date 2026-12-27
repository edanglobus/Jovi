// HTTP side of the admin page (B681). Behind platform/http/admin-door.ts, which stands before every
// path under /v1/admin; the database checks the admin and the code again.
import {
  ADMIN_LIMIT_MAX,
  getAdminBusiness,
  listAdminChanges,
  listAdminPlans,
  searchAdminBusinesses,
  setBusinessFeature,
  setBusinessPlan,
} from "@jovi/shared";
import type { Hono } from "hono";
import { type AppError, conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type { adminPage } from "../../application/admin";
import type { WriteRefusal } from "../../application/ports";

const badCursor = () =>
  validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
const noBusiness = () => notFound("not_found", "No such business");

const refusals: Record<WriteRefusal | "bad_end", () => AppError> = {
  not_found: noBusiness,
  changed_since: () =>
    conflict("changed_since", "It changed since you looked. Nothing was saved. Look again"),
  limit_needed: () =>
    conflict("limit_needed", `This feature stops at a number a month: 1 to ${ADMIN_LIMIT_MAX}`),
  no_limit_here: () =>
    validationFailed([{ path: "monthLimit", message: "This feature is only counted" }]),
  unknown_plan: () => validationFailed([{ path: "plan", message: "No such plan" }]),
  bad_end: () =>
    validationFailed([{ path: "endsAt", message: "Pick a time from now to 5 years ahead" }]),
};

export function mountAdminRoutes(app: Hono<AppEnv>, admin: ReturnType<typeof adminPage>): void {
  mountRoute(app, searchAdminBusinesses, async ({ caller, body }) => {
    const page = await admin.searchBusinesses(caller, body);
    if (!page.ok) throw badCursor();
    return page.value;
  });

  mountRoute(app, getAdminBusiness, async ({ caller, params }) => {
    const business = await admin.getBusiness(caller, params.businessId);
    if (!business) throw noBusiness();
    return business;
  });

  mountRoute(app, setBusinessPlan, async ({ caller, params, body: { plan, reason, seen } }) => {
    const saved = await admin.setPlan(caller, { ...params, plan, reason, seen: seen.plan });
    if (!saved.ok) throw refusals[saved.error]();
    return saved.value;
  });

  mountRoute(app, setBusinessFeature, async ({ caller, params, body }) => {
    const { reason, seen, ...wish } = body;
    const { businessId, key: feature } = params;
    const saved = await admin.setFeature(caller, { businessId, feature, wish, reason, seen });
    if (!saved.ok) throw refusals[saved.error]();
    return saved.value;
  });

  mountRoute(app, listAdminPlans, async ({ caller }) => {
    return { plans: await admin.listPlans(caller) };
  });

  mountRoute(app, listAdminChanges, async ({ caller, query }) => {
    const page = await admin.listChanges(caller, query);
    if (!page.ok) throw badCursor();
    return page.value;
  });
}
