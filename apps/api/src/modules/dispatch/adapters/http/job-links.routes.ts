// HTTP side of a job sent by link (B653, spec 2026-12-25-2200-job-by-link, b653.md). The definers check
// the rights again, live.
import { listJobLinks, type Result, renewJobLink, sendJobLink, stopJobLink } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { JobLinks } from "../../application/job-links";
import type { LinkRefusal } from "../../application/ports";

const conflicts: Record<Exclude<LinkRefusal, "not_found">, string> = {
  job_not_open: "This job is already taken, done or canceled",
  already_member: "This phone number is of someone on your team. Send the job in the app",
  link_ended: "This link is over. Send the job again",
  job_closed: "This job is done or canceled",
  link_not_theirs: "Someone else has this job",
  already_taken: "They already took this job",
  idempotency_key_reused: "This Idempotency-Key was sent before with another request",
};

async function answer<T>(result: Promise<Result<T, LinkRefusal>>): Promise<T> {
  const done = await result;
  if (done.ok) return done.value;
  if (done.error === "not_found") throw notFound("not_found", "Not found");
  throw conflict(done.error, conflicts[done.error]);
}

export function mountJobLinkRoutes(app: Hono<AppEnv>, { jobLinks }: { jobLinks: JobLinks }): void {
  // Two rights: team.manage for the share and a new person, job.assign for the offer.
  mountRoute(app, sendJobLink, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "team.manage");
    assertCan(caller, body.businessId, "job.assign");
    const once = { key, requestHash: requestHash(sendJobLink.id, { params, body }) };
    return answer(jobLinks.send(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, listJobLinks, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.assign");
    return { links: await answer(jobLinks.list(caller.userId, { ...query, ...params })) };
  });

  // Two rights again: the new link shows the share.
  mountRoute(app, renewJobLink, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "team.manage");
    assertCan(caller, body.businessId, "job.assign");
    const once = { key, requestHash: requestHash(renewJobLink.id, { params, body }) };
    return answer(jobLinks.renew(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, stopJobLink, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.assign");
    return { link: await answer(jobLinks.stop(caller.userId, { ...body, ...params })) };
  });
}
