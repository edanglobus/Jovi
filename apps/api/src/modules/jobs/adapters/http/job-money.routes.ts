// HTTP side of a done job's money for Past job (spec 2026-12-21-1030-past-job-full, B316).
import { getJobMoney as getJobMoneyRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { getJobMoney } from "../../application/get-job-money";

export interface JobMoneyRouteDeps {
  getJobMoney: ReturnType<typeof getJobMoney>;
}

export function mountJobMoneyRoutes(app: Hono<AppEnv>, deps: JobMoneyRouteDeps) {
  mountRoute(app, getJobMoneyRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.view_all");
    const result = await deps.getJobMoney(caller.userId, query.businessId, params.jobId);
    if (result.ok) return { money: result.value };
    if (result.error === "not_found") throw notFound("not_found", "Not found");
    throw conflict("illegal_status_change", "Only a done job has saved money");
  });
}
