// Spec: agent-os/specs/2026-12-15-0549-who-gets-it (Send to all, I'll take it, Assign directly,
// Permissions). Create job first, then the option's call; retries never make a second job.
import type { ApiResult, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { overlapDialog } from "./assign";
import { chosenBusinessId } from "./business";
import { createDispatchFlow, sentToastText } from "./dispatch-flow";
import { emptyDraft, type NewJobDraft } from "./form";
import { withWho } from "./who";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const OUTLET = "0193b6a0-7c00-7000-8000-0000000000e1";
const outletRepair: JobType = {
  id: OUTLET,
  key: "outlet_repair",
  name: "Outlet repair",
  icon: "outlet",
  durationMinutes: 60,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
};
const can = { canAssign: true, canAccept: true, canList: true };
const JOB_TYPE = { jobType: outletRepair, can };

const filled = (who: "all" | "pick" | "assign" | "self"): NewJobDraft => ({
  ...withWho(emptyDraft(JOB), who),
  phone: "555-123-4567",
  street: "1 Main St",
  jobTypeId: OUTLET,
  ...(who === "assign" ? { assignTo: { id: MIKE, name: "Mike" } } : {}),
  ...(who === "pick"
    ? {
        offerTo: [
          { id: "dani", name: "Dani" },
          { id: "mike", name: "Mike" },
        ],
      }
    : {}),
});

const created: ApiResult<unknown> = { ok: true, value: { job: { id: JOB }, customer: null } };
const offers = (n: number): ApiResult<unknown> => ({
  ok: true,
  value: {
    job: { id: JOB },
    offers: Array.from({ length: n }, (_, i) => ({ id: `o${i}`, techId: `t${i}` })),
  },
});
const assigned: ApiResult<unknown> = { ok: true, value: { job: { id: JOB } } };
const fail = (status: number, code: string, message = code): ApiResult<unknown> => ({
  ok: false,
  status,
  error: { code, message },
});
const offline: ApiResult<unknown> = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};

interface Sent {
  route: string;
  input: {
    params?: { jobId?: string };
    query?: Record<string, unknown>;
    body?: Record<string, unknown>;
  };
}

function fakeCall(answers: Record<string, ApiResult<unknown>[]>) {
  const sent: Sent[] = [];
  const call = async (route: { id: string }, input: Sent["input"]) => {
    sent.push({ route: route.id, input });
    const next = answers[route.id]?.shift();
    if (!next) throw new Error(`no answer queued for ${route.id}`);
    return next;
  };
  return { call, sent, routes: () => sent.map((s) => s.route) };
}

const flowOf = (
  fake: ReturnType<typeof fakeCall>,
  extra: {
    businessId?: string;
    lastBusiness?: { save(businessId: string): Promise<void> };
  } = {},
) =>
  createDispatchFlow({
    call: fake.call as never,
    newKey: () => "key",
    businessId: extra.businessId ?? BUSINESS,
    selfId: OWNER,
    lastBusiness: extra.lastBusiness,
  });

const offerKeys = (fake: ReturnType<typeof fakeCall>) =>
  fake.sent
    .filter((one) => one.route === "sendOffers")
    .map((one) => (one.input as { idempotencyKey?: string }).idempotencyKey);

describe("Send to all", () => {
  it("Given Send to all, when the owner taps Send job, then Create job is sent, then `sendOffers` for the new job with the same `businessId` and no `techIds`", async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offers(3)] });

    await flowOf(fake).send(filled("all"), JOB_TYPE);

    expect(fake.routes()).toEqual(["createJob", "sendOffers"]);
    expect(fake.sent[1]?.input.params).toEqual({ jobId: JOB });
    expect(fake.sent[1]?.input.body).toEqual({ businessId: BUSINESS });
  });

  it('Given `sendOffers` answers 201 with three offers, when it lands, then New job closes to Today and Today shows "Job sent, Offered to 3, waiting"', async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offers(3)] });

    const outcome = await flowOf(fake).send(filled("all"), JOB_TYPE);

    expect(outcome).toEqual({
      kind: "offers_sent",
      count: 3,
      jobId: JOB,
      name: null,
      techIds: ["t0", "t1", "t2"],
    });
    expect(sentToastText(3)).toBe("Sent to 3 techs");
  });

  it("Given `sendOffers` answers 409 `no_techs`, when it lands, then New job says the job was created but no tech is available to take it, with Done", async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [fail(409, "no_techs")] });

    const outcome = await flowOf(fake).send(filled("all"), JOB_TYPE);

    expect(outcome).toEqual({ kind: "no_techs" });
  });

  it("Given Create job succeeded and `sendOffers` failed offline, when the owner taps Try again, then only `sendOffers` is sent again (no second job)", async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offline, offers(2)] });
    const flow = flowOf(fake);
    await flow.send(filled("all"), JOB_TYPE);

    const outcome = await flow.tryAgain();

    expect(outcome).toEqual({
      kind: "offers_sent",
      count: 2,
      jobId: JOB,
      name: null,
      techIds: ["t0", "t1"],
    });
    expect(fake.routes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
  });

  it("Given two picked techs (B858) and no answer (B698), when Try again is pressed, then the offer goes to exactly those two with the same key", async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offline, offers(2)] });
    let made = 0;
    const flow = createDispatchFlow({
      call: fake.call as never,
      newKey: () => `key-${++made}`,
      businessId: BUSINESS,
      selfId: OWNER,
    });

    await flow.send(filled("pick"), JOB_TYPE);
    const outcome = await flow.tryAgain();

    const sent = fake.sent.filter((one) => one.route === "sendOffers").map((one) => one.input);
    expect(outcome).toEqual({
      kind: "offers_sent",
      count: 2,
      jobId: JOB,
      name: null,
      techIds: ["t0", "t1"],
    });
    expect(sent).toEqual(
      ["key-1", "key-1"].map((idempotencyKey) => ({
        params: { jobId: JOB },
        body: { businessId: BUSINESS, techIds: ["dani", "mike"] },
        idempotencyKey,
      })),
    );
  });

  // Two presses, or the same draft sent again after no answer (B698).
  it("Given no answer, when the same techs are sent again, in any order, then the same key goes; with other techs, a new one", async () => {
    const fake = fakeCall({
      createJob: [created, created, created],
      sendOffers: [offline, offline, offline, offers(1)],
    });
    let made = 0;
    const flow = createDispatchFlow({
      call: fake.call as never,
      newKey: () => `key-${++made}`,
      businessId: BUSINESS,
      selfId: OWNER,
    });
    const draft = filled("pick");

    await flow.send(draft, JOB_TYPE);
    await flow.send({ ...draft, offerTo: [...draft.offerTo].reverse() }, JOB_TYPE);
    await flow.tryAgain();
    await flow.send({ ...draft, offerTo: draft.offerTo.slice(0, 1) }, JOB_TYPE);

    expect(offerKeys(fake)).toEqual(["key-1", "key-1", "key-1", "key-2"]);
  });

  it("Given an offer that worked (B698), when the same techs are sent again, then a new key goes", async () => {
    const fake = fakeCall({ createJob: [created, created], sendOffers: [offers(2), offers(2)] });
    let made = 0;
    const flow = createDispatchFlow({
      call: fake.call as never,
      newKey: () => `key-${++made}`,
      businessId: BUSINESS,
      selfId: OWNER,
    });
    await flow.send(filled("pick"), JOB_TYPE);

    await flow.send(filled("pick"), JOB_TYPE);

    expect(offerKeys(fake)).toEqual(["key-1", "key-2"]);
  });
});

describe("I'll take it", () => {
  it("Given I'll take it, when the owner taps Send job, then Create job is sent, then `assignJob` with the owner's own id as `techId` and `allowOverlap` false; 200 closes New job", async () => {
    const fake = fakeCall({ createJob: [created], assignJob: [assigned] });

    const outcome = await flowOf(fake).send(filled("self"), JOB_TYPE);

    expect(fake.routes()).toEqual(["createJob", "assignJob"]);
    expect(fake.sent[1]?.input.body).toEqual({
      businessId: BUSINESS,
      techId: OWNER,
      allowOverlap: false,
    });
    expect(outcome).toEqual({ kind: "created" });
  });

  it('Given `assignJob` answers 409 `tech_busy`, when it lands, then the overlap dialog reads "You\'re busy then" and "Take it anyway"; "anyway" sends `assignJob` again with `allowOverlap` true and no second Create job', async () => {
    const fake = fakeCall({
      createJob: [created],
      assignJob: [fail(409, "tech_busy"), assigned],
    });
    const flow = flowOf(fake);

    const outcome = await flow.send(filled("self"), JOB_TYPE);
    const dialog = overlapDialog({
      techName: "You",
      self: true,
      busyJobIds: [],
      calendar: undefined,
    });
    await flow.assignAnyway();

    expect(outcome.kind).toBe("tech_busy");
    expect(dialog.title).toBe("You're busy then");
    expect(dialog.body).toBe("You have another job then.");
    expect(dialog.anyway).toBe("Take it anyway");
    expect(fake.routes()).toEqual(["createJob", "assignJob", "assignJob"]);
    expect(fake.sent[2]?.input.body?.allowOverlap).toBe(true);
  });
});

describe("Assign directly (calendar slot, B137 unchanged)", () => {
  it("Given Assign directly with Mike, when the owner taps Send job, then Create job then `assignJob` with Mike's id is sent, and the B137 overlap dialog and retry still apply", async () => {
    const fake = fakeCall({
      createJob: [created],
      assignJob: [fail(409, "tech_busy"), offline, assigned],
    });
    const flow = flowOf(fake);

    const first = await flow.send(filled("assign"), JOB_TYPE);
    const second = await flow.assignAnyway();
    const third = await flow.tryAgain();

    expect(fake.sent[1]?.input.body).toEqual({
      businessId: BUSINESS,
      techId: MIKE,
      allowOverlap: false,
    });
    expect(first.kind).toBe("tech_busy");
    expect(second.kind).toBe("assign_offline");
    expect(third.kind).toBe("created");
    expect(fake.routes()).toEqual(["createJob", "assignJob", "assignJob", "assignJob"]);
  });
});

describe("Permissions", () => {
  it("Given a person with `job.create` but without `job.assign`, when they tap Create job, then only Create job is sent", async () => {
    const fake = fakeCall({ createJob: [created] });

    const outcome = await flowOf(fake).send(filled("all"), {
      ...JOB_TYPE,
      can: { ...can, canAssign: false },
    });

    expect(outcome).toEqual({ kind: "created" });
    expect(fake.routes()).toEqual(["createJob"]);
  });

  it("Given a person in businesses A and B creating in B, when offers or the assign are sent, then they name business B", async () => {
    const offersFake = fakeCall({ createJob: [created], sendOffers: [offers(1)] });
    const assignFake = fakeCall({ createJob: [created], assignJob: [assigned] });

    await flowOf(offersFake, { businessId: BUSINESS_B }).send(filled("all"), JOB_TYPE);
    await flowOf(assignFake, { businessId: BUSINESS_B }).send(filled("self"), JOB_TYPE);

    expect(offersFake.sent[1]?.input.body?.businessId).toBe(BUSINESS_B);
    expect(assignFake.sent[1]?.input.body?.businessId).toBe(BUSINESS_B);
  });
});

// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker (B80): the chosen business goes
// in the body and is saved as last used once the job is created.
describe("business picker on send", () => {
  it("Given a job is sent in business B, when it is created, then B is saved as last used for this person", async () => {
    const saved: string[] = [];
    const fake = fakeCall({ createJob: [created], sendOffers: [offers(1)] });
    const flow = flowOf(fake, {
      businessId: BUSINESS_B,
      lastBusiness: {
        save: async (id: string) => {
          saved.push(id);
        },
      },
    });

    await flow.send(filled("all"), JOB_TYPE);

    expect(saved).toEqual([BUSINESS_B]);
  });

  it("Given B is chosen, when the job is sent, then createJob gets businessId B", async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offers(1)] });
    const chosen = chosenBusinessId(
      { [BUSINESS]: ["job.create"], [BUSINESS_B]: ["job.create"] },
      { fixed: null, lastUsed: BUSINESS_B },
    );

    await flowOf(fake, { businessId: chosen ?? BUSINESS }).send(filled("all"), JOB_TYPE);

    expect(fake.sent[0]?.route).toBe("createJob");
    expect(fake.sent[0]?.input.body?.businessId).toBe(BUSINESS_B);
  });
});
