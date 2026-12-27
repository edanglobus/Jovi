// HTTP side of a link for anyone (B663, spec 2026-12-25-2200-job-by-link, b663.md): make, stop, who
// asked, take one off the list. The definers check the rights again, live.
import { listJobAsks, makeOpenLink, type Result, removeJobAsk, stopOpenLink } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { OpenLinks } from "../../application/open-links";
import type { OpenLinkRefusal } from "../../application/ports";

const conflicts: Record<Exclude<OpenLinkRefusal, "not_found">, string> = {
  job_not_open: "This job is already taken, done or canceled",
  open_link_exists: "This job already has an open link. Stop it first",
  link_ended: "This link is over, or somebody asked on it. Look at the list",
  idempotency_key_reused: "This Idempotency-Key was sent before with another request",
};

async function answer<T>(result: Promise<Result<T, OpenLinkRefusal>>): Promise<T> {
  const done = await result;
  if (done.ok) return done.value;
  if (done.error === "not_found") throw notFound("not_found", "Not found");
  throw conflict(done.error, conflicts[done.error]);
}

export function mountOpenLinkRoutes(app: Hono<AppEnv>, { openLinks }: { openLinks: OpenLinks }) {
  // Two rights: team.manage for the share and the numbers, job.assign for who gets the job.
  mountRoute(app, makeOpenLink, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "team.manage");
    assertCan(caller, body.businessId, "job.assign");
    const once = { key, requestHash: requestHash(makeOpenLink.id, { params, body }) };
    return answer(openLinks.make(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, stopOpenLink, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.assign");
    return { openLink: await answer(openLinks.stop(caller.userId, { ...body, ...params })) };
  });

  mountRoute(app, listJobAsks, ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    assertCan(caller, query.businessId, "job.assign");
    return answer(openLinks.asks(caller.userId, { ...query, ...params }));
  });

  mountRoute(app, removeJobAsk, ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    assertCan(caller, query.businessId, "job.assign");
    return answer(openLinks.remove(caller.userId, { ...query, ...params }));
  });
}
