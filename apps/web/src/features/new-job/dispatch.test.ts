// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (F1 open job, Who gets it, States).
// Send job: create, then offer or assign. The created job is kept, so no retry makes a second.
import type { ApiResult, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createDispatch, type DispatchCall } from "./dispatch";
import { emptyDraft, type NewJobDraft } from "./form";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000f1";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const ME = "0193b6a0-7c00-7000-8000-0000000000a9";

const acType: JobType = {
  id: AC,
  key: "ac_service",
  name: "AC service call",
  icon: "fan",
  durationMinutes: 60,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
};

const draft = (parts: Partial<NewJobDraft> = {}): NewJobDraft => ({
  ...emptyDraft(JOB),
  phone: "7185550142",
  address: "412 7th Ave",
  jobTypeId: AC,
  ...parts,
});

const ok = (value: unknown = {}): ApiResult<unknown> => ({ ok: true, value });
const failed = (code: string, details?: { path: string; message: string }[]) =>
  ({
    ok: false,
    error: { code, message: `${code} words`, ...(details ? { details } : {}) },
  }) as ApiResult<unknown>;

/** A fake call: answers by route id from a queue, and records what was asked. */
function fakeCall(answers: Record<string, ApiResult<unknown>[]>) {
  const calls: { route: string; input: Record<string, unknown> }[] = [];
  const call: DispatchCall = async (route, input) => {
    calls.push({ route: route.id, input: input as Record<string, unknown> });
    return answers[route.id]?.shift() ?? ok({ offers: [] });
  };
  return { call, calls, routes: () => calls.map((one) => one.route) };
}

const flow = (call: DispatchCall, canAssign = true) =>
  createDispatch({ call, businessId: A, selfId: ME, canAssign });

describe("Send job (B79)", () => {
  it("Given Send to all, when Send job is pressed, then the job is created and then offered to everyone", async () => {
    const api = fakeCall({ sendOffers: [ok({ offers: [{}, {}] })] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
    expect(api.calls[1]?.input).toEqual({ params: { jobId: JOB }, body: { businessId: A } });
  });

  it("Given I'll take it, when Send job is pressed, then the job is created and then assigned to the signed-in person", async () => {
    const api = fakeCall({ assignJob: [ok({ job: {} })] });

    const outcome = await flow(api.call).send(draft({ who: "self" }), { jobType: acType });

    expect(outcome).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "assignJob"]);
    expect(api.calls[1]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: A, techId: ME, allowOverlap: false },
    });
  });

  it("Given no job.assign, when the job is sent, then only createJob is sent", async () => {
    const api = fakeCall({});

    const outcome = await flow(api.call, false).send(draft({ who: "self" }), { jobType: acType });

    expect(outcome).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob"]);
  });

  it("Given no tech can take it (409 no_techs), when the offer answer comes back, then the job is kept and no second job is made", async () => {
    const api = fakeCall({ sendOffers: [failed("no_techs")] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "no_techs" });
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
  });

  it("Given the offer did not reach the API, when Try again is pressed, then only the offer is sent again", async () => {
    const api = fakeCall({ sendOffers: [failed("service_unavailable"), ok({ offers: [{}] })] });
    const send = flow(api.call);

    const first = await send.send(draft(), { jobType: acType });
    const again = await send.tryAgain();

    expect(first).toEqual({ kind: "dispatch_offline" });
    expect(again).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
  });

  it("Given the assign did not reach the API, when Try again is pressed, then only the assign is sent again", async () => {
    const api = fakeCall({ assignJob: [failed("service_unavailable"), ok({ job: {} })] });
    const send = flow(api.call);

    await send.send(draft({ who: "self" }), { jobType: acType });
    const again = await send.tryAgain();

    expect(again).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "assignJob", "assignJob"]);
  });

  it("Given I'll take it and the person has another job then (409 tech_busy), when Assign anyway is pressed, then the assign is sent again with allowOverlap", async () => {
    const api = fakeCall({ assignJob: [failed("tech_busy"), ok({ job: {} })] });
    const send = flow(api.call);

    const first = await send.send(draft({ who: "self" }), { jobType: acType });
    const anyway = await send.assignAnyway();

    expect(first).toEqual({ kind: "tech_busy" });
    expect(anyway).toEqual({ kind: "sent" });
    expect(api.calls[2]?.input).toMatchObject({ body: { techId: ME, allowOverlap: true } });
    expect(api.routes()).toEqual(["createJob", "assignJob", "assignJob"]);
  });

  it("Given another dispatch error, when it comes back, then its words show and the job is kept", async () => {
    const api = fakeCall({ sendOffers: [failed("job_not_open")] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "dispatch_failed", message: "job_not_open words" });
  });
});

describe("Create job answers (F1)", () => {
  it("Given the phone already has an open job (409 open_job_exists), when Create anyway is pressed, then it sends again with allowOpenJob and the same job id", async () => {
    const api = fakeCall({ createJob: [failed("open_job_exists"), ok({ job: {} })] });
    const send = flow(api.call);

    const first = await send.send(draft(), { jobType: acType });
    const anyway = await send.send(draft(), { jobType: acType, allowOpenJob: true });

    expect(first).toEqual({ kind: "open_job" });
    expect(anyway).toEqual({ kind: "sent" });
    expect(api.calls[1]?.input).toMatchObject({ body: { id: JOB, allowOpenJob: true } });
  });

  it("Given the API refuses a field (400 validation_failed), when the answer comes back, then the field errors come back by path", async () => {
    const api = fakeCall({
      createJob: [failed("validation_failed", [{ path: "address", message: "Too long" }])],
    });

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "invalid", fieldErrors: { address: "Too long" } });
    expect(api.routes()).toEqual(["createJob"]);
  });

  it("Given sending fails on the network, when Send job is pressed, then it reports offline and nothing else is sent", async () => {
    const api = fakeCall({ createJob: [failed("service_unavailable")] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "offline" });
    expect(api.routes()).toEqual(["createJob"]);
  });
});
