// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (F1 open job, Who gets it, States).
// Create job: create, then offer when Send to free techs. The created job is kept, so no retry makes a second.
import type { ApiResult, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createDispatch, type DispatchCall } from "./dispatch";
import { emptyDraft, type NewJobDraft } from "./form";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000f1";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const FREE = ["0193b6a0-7c00-7000-8000-0000000000a2", "0193b6a0-7c00-7000-8000-0000000000a3"];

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

const flow = (call: DispatchCall) => {
  let made = 0;
  return createDispatch({ call, businessId: A, newKey: () => `key-${++made}` });
};

describe("Create job (B79)", () => {
  it("Given Send to free techs, when Create job is pressed, then the job is created and then offered to the free techs", async () => {
    const api = fakeCall({ sendOffers: [ok({ offers: [{}, {}] })] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType, freeTechIds: FREE });

    expect(outcome).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
    expect(api.calls[1]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: A, techIds: FREE, only: "taking_offers" },
      idempotencyKey: "key-1",
    });
  });

  it("Given no tech can take it (409 no_techs), when the offer answer comes back, then the job is kept and no second job is made", async () => {
    const api = fakeCall({ sendOffers: [failed("no_techs")] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType, freeTechIds: FREE });

    expect(outcome).toEqual({ kind: "no_techs" });
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
  });

  it("Given the offer did not reach the API, when Try again is pressed, then only the offer is sent again", async () => {
    const api = fakeCall({ sendOffers: [failed("service_unavailable"), ok({ offers: [{}] })] });
    const send = flow(api.call);

    const first = await send.send(draft(), { jobType: acType, freeTechIds: FREE });
    const again = await send.tryAgain();

    expect(first).toEqual({ kind: "dispatch_offline" });
    expect(again).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
    // B698: the same key, so a first try that did land pushes nobody twice.
    expect(api.calls.map((one) => one.input.idempotencyKey)).toEqual([undefined, "key-1", "key-1"]);
  });

  it("Given another dispatch error, when it comes back, then its words show and the job is kept", async () => {
    const api = fakeCall({ sendOffers: [failed("job_not_open")] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType, freeTechIds: FREE });

    expect(outcome).toEqual({ kind: "dispatch_failed", message: "job_not_open words" });
  });
});

// Spec: agent-os/specs/2026-12-23-1120-offers-free-techs-only
describe("Send to free techs with no board (B501)", () => {
  it("Given no board, then `sendOffers` goes with no ids and no `only`", async () => {
    const api = fakeCall({});

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
    expect(api.calls[1]?.input.body).toEqual({ businessId: A });
  });
});

describe("Leave unassigned (B79)", () => {
  it("Given Leave unassigned, when Create job is pressed, then only createJob is sent", async () => {
    const api = fakeCall({});

    const outcome = await flow(api.call).send(draft({ who: "none" }), { jobType: acType });

    expect(outcome).toEqual({ kind: "sent" });
    expect(api.routes()).toEqual(["createJob"]);
  });
});

describe("Assign with nobody to name (B380)", () => {
  it.each([
    ["Me, and the caller is not known", { who: "me" as const }, { me: "" }],
    ["Me, and no caller is passed", { who: "me" as const }, {}],
    ["One tech, and none is picked", { who: "one" as const, techId: null }, {}],
  ])(
    "Given %s, when the job is made, then it says the job was not given out",
    async (_name, parts, options) => {
      const api = fakeCall({});

      const outcome = await flow(api.call).send(draft(parts), { jobType: acType, ...options });

      expect(outcome).toEqual({
        kind: "dispatch_failed",
        message: "Open the job and pick who gets it.",
      });
      expect(api.routes()).toEqual(["createJob"]);
    },
  );
});

describe("Create job answers (F1)", () => {
  it("Given the phone already has an open job (409 open_job_exists), when Create anyway is pressed, then it sends again with allowOpenJob and the same job id", async () => {
    const api = fakeCall({ createJob: [failed("open_job_exists"), ok({ job: {} })] });
    const send = flow(api.call);

    const first = await send.send(draft(), { jobType: acType });
    const anyway = await send.send(draft(), {
      jobType: acType,
      allowOpenJob: true,
      freeTechIds: FREE,
    });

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

  it("Given sending fails on the network, when Create job is pressed, then it reports offline and nothing else is sent", async () => {
    const api = fakeCall({ createJob: [failed("service_unavailable")] });

    const outcome = await flow(api.call).send(draft(), { jobType: acType });

    expect(outcome).toEqual({ kind: "offline" });
    expect(api.routes()).toEqual(["createJob"]);
  });
});
