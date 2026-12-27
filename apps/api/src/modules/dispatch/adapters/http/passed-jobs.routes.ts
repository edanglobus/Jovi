// HTTP side of a job passed to another business (B661, spec 2026-12-26-1000-pass-to-business). The
// definers check the rights again, live. No route makes the code yet (B725).
import { lookAtPassedJob, type Result, takePassedJob } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { PassedJobs } from "../../application/passed-jobs";
import type { TakePassRefusal } from "../../application/ports";

const conflicts: Record<Exclude<TakePassRefusal, "not_found">, string> = {
  code_ended: "This code is over. Open the job's link again",
  job_started: "This job has already started. Finish it on the link's page",
  own_business: "This business sent the job. Pick another one",
  linked_elsewhere: "Jobs from this business already go to another business",
  already_linked: "This business already gets jobs from them under another phone number",
  idempotency_key_reused: "This Idempotency-Key was sent before with another request",
};

async function answer<T>(result: Promise<Result<T, TakePassRefusal>>): Promise<T> {
  const done = await result;
  if (done.ok) return done.value;
  if (done.error === "not_found") throw notFound("not_found", "Not found");
  throw conflict(done.error, conflicts[done.error]);
}

export function mountPassedJobRoutes(
  app: Hono<AppEnv>,
  { passedJobs }: { passedJobs: PassedJobs },
): void {
  mountRoute(app, lookAtPassedJob, ({ caller, body }) => {
    return answer(passedJobs.look(caller.userId, body.code));
  });

  // Two rights: team.manage as it links two businesses, job.assign for the job.
  mountRoute(app, takePassedJob, async ({ caller, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "team.manage");
    assertCan(caller, body.businessId, "job.assign");
    const once = { key, requestHash: requestHash(takePassedJob.id, body) };
    return { job: await answer(passedJobs.take(caller.userId, body, once)) };
  });
}
