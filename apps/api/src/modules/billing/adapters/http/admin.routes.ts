// HTTP side of the admin page (B681, B848). Behind platform/http/admin-door.ts, which stands before every
// path under /v1/admin; the database checks the admin and the code again.
import {
  ADMIN_DAY_LIMIT_MAX,
  ADMIN_LIMIT_MAX,
  getAdminBusiness,
  listAdminChanges,
  listAdminFeatures,
  listAdminPlans,
  searchAdminBusinesses,
  setBusinessFeature,
  setBusinessPlan,
  setFeatureSwitch,
  setPlan,
} from "@jovi/shared";
import type { Hono } from "hono";
import { type AppError, conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type { adminPage } from "../../application/admin";
import type { PlanRefusal, PlanValue, SwitchRefusal, WriteRefusal } from "../../application/ports";

const badCursor = () =>
  validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
const noBusiness = () => notFound("not_found", "No such business");

const changedSince = () =>
  conflict("changed_since", "It changed since you looked. Nothing was saved. Look again");
const limitNeeded = () =>
  conflict("limit_needed", `This feature stops at a number a month: 1 to ${ADMIN_LIMIT_MAX}`);
const onlyCounted = (path: string) =>
  validationFailed([{ path, message: "This feature is only counted" }]);
const badDayLimit = (message: string) => () => validationFailed([{ path: "dayLimit", message }]);

const refusals: Record<WriteRefusal | "bad_end", () => AppError> = {
  not_found: noBusiness,
  changed_since: changedSince,
  limit_needed: limitNeeded,
  no_limit_here: () => onlyCounted("monthLimit"),
  unknown_plan: () => validationFailed([{ path: "plan", message: "No such plan" }]),
  bad_end: () =>
    validationFailed([{ path: "endsAt", message: "Pick a time from now to 5 years ahead" }]),
};

const switchRefusals: Record<SwitchRefusal, () => AppError> = {
  not_found: () => notFound("not_found", "No such feature"),
  changed_since: changedSince,
  no_limit_here: () => onlyCounted("dayLimit"),
  day_limit_needed: badDayLimit("A number can be changed, not removed"),
  day_limit_too_high: badDayLimit(`At most ${ADMIN_DAY_LIMIT_MAX} a day`),
};

function planRefused(refusal: PlanRefusal, wish: PlanValue): AppError {
  switch (refusal.outcome) {
    case "not_found":
      return notFound("not_found", "No such plan");
    case "changed_since":
      return changedSince();
    case "limit_needed":
      return limitNeeded();
    case "no_limit_here": {
      const line = wish.features.findIndex(({ key }) => key === refusal.feature);
      return onlyCounted(`features.${line}.monthLimit`);
    }
  }
}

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

  mountRoute(app, setPlan, async ({ caller, params, body: { reason, seen, ...wish } }) => {
    const answer = await admin.editPlan(caller, { plan: params.key, wish, reason, seen });
    if (answer.outcome !== "saved") throw planRefused(answer, wish);
    return { plans: answer.plans };
  });

  mountRoute(app, listAdminFeatures, async ({ caller }) => {
    return admin.listSwitches(caller);
  });

  mountRoute(app, setFeatureSwitch, async ({ caller, params, body: { reason, seen, ...wish } }) => {
    const saved = await admin.editSwitch(caller, { feature: params.key, wish, reason, seen });
    if (!saved.ok) throw switchRefusals[saved.error]();
    return saved.value;
  });

  mountRoute(app, listAdminChanges, async ({ caller, query }) => {
    const page = await admin.listChanges(caller, query);
    if (!page.ok) throw badCursor();
    return page.value;
  });
}
