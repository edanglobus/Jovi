// HTTP side of "Nice work" (spec 2026-12-27-1520-nice-work).
import {
  giveThanks as giveThanksRoute,
  listMyThanks as listMyThanksRoute,
  markThanksSeen as markThanksSeenRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { type AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { ThanksRefusal } from "../../application/ports";
import type { giveThanks, listMyThanks, markThanksSeen } from "../../application/thanks";

export interface ThanksRouteDeps {
  giveThanks: ReturnType<typeof giveThanks>;
  listMyThanks: ReturnType<typeof listMyThanks>;
  markThanksSeen: ReturnType<typeof markThanksSeen>;
}

const refusals: Record<ThanksRefusal, () => AppError> = {
  not_found: () => notFound("not_found", "Not found"),
  not_thankable: () => conflict("not_thankable", "There is no tech to thank for this job"),
  already_thanked: () => conflict("already_thanked", "Something was already said about this job"),
};

export function mountThanksRoutes(app: Hono<AppEnv>, deps: ThanksRouteDeps) {
  mountRoute(app, giveThanksRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.view_all");
    const given = await deps.giveThanks(caller.userId, { ...body, jobId: params.jobId });
    if (!given.ok) throw refusals[given.error]();
  });
  mountRoute(app, listMyThanksRoute, async ({ caller }) => {
    return deps.listMyThanks(caller.userId);
  });
  mountRoute(app, markThanksSeenRoute, async ({ caller, params }) => {
    const seen = await deps.markThanksSeen(caller.userId, params.thanksId);
    if (!seen.ok) throw refusals.not_found();
  });
}
