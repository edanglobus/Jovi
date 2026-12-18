// HTTP side of split percents (spec 2026-12-15-0529-tech-percent).
import {
  getBusinessSplit as getBusinessSplitRoute,
  setBusinessSplit as setBusinessSplitRoute,
  setMemberPercent as setMemberPercentRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type {
  getBusinessSplit,
  setBusinessSplit,
  setMemberPercent,
} from "../../application/split-percents";

export interface SplitPercentRouteDeps {
  setMemberPercent: ReturnType<typeof setMemberPercent>;
  setBusinessSplit: ReturnType<typeof setBusinessSplit>;
  getBusinessSplit: ReturnType<typeof getBusinessSplit>;
}

// The contract checks 0-100 first; the database checks again and has the last word.
const badPercent = (path: string) =>
  validationFailed([{ path, message: "Use a whole number from 0 to 100" }]);

export function mountSplitPercentRoutes(app: Hono<AppEnv>, deps: SplitPercentRouteDeps) {
  mountRoute(app, setMemberPercentRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.setMemberPercent(
      caller.userId,
      body.businessId,
      body.userId,
      body.techPercent,
    );
    if (result.ok) return result.value;
    if (result.error === "invalid_percent") throw badPercent("techPercent");
    throw notFound("not_found", "This person is not in your team");
  });

  mountRoute(app, setBusinessSplitRoute, async ({ caller, params, body }) => {
    assertCan(caller, params.businessId, "business.manage");
    const result = await deps.setBusinessSplit(
      caller.userId,
      params.businessId,
      body.defaultTechPercent,
    );
    if (result.ok) return result.value;
    if (result.error === "invalid_percent") throw badPercent("defaultTechPercent");
    throw notFound("not_found", "This business was not found");
  });

  mountRoute(app, getBusinessSplitRoute, async ({ caller, params }) => {
    assertCan(caller, params.businessId, "team.manage");
    const result = await deps.getBusinessSplit(caller.userId, params.businessId);
    if (result.ok) return result.value;
    throw notFound("not_found", "This business was not found");
  });
}
