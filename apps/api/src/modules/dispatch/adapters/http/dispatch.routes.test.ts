import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { type AppDeps, createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a4";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ACCEPTED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const NO_OFFER_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const NOBODY_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
const SENT = "2026-12-14T00:20:00.123456+00:00";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.assign", "job.accept"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  dan: { userId: DAN, businesses: { [BUSINESS]: ["job.accept"] } },
  // In the business, but may not accept jobs (B75 permissions).
  hal: {
    userId: "0193b6a0-7c00-7000-8000-0000000000a5",
    businesses: { [BUSINESS]: ["job.view_all"] },
  },
  // Removed from the only business, and the token was made after that (B361).
  nobody: { userId: "0193b6a0-7c00-7000-8000-0000000000a7", businesses: {} },
};

const jobAnswer = (status: string, techId: string | null) => ({
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: CARLA,
  job_type_id: TYPE,
  status,
  tech_id: techId,
  address: "1 Main St, Austin",
  scheduled_at: null,
  urgent: true,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: "Gate 42",
  custom_fields: { car_make: "Honda" },
  created_at: SENT,
  stuck: false,
  duration_minutes: 60,
});

const caller = (params: readonly unknown[]) => params.at(-1);

type Params = readonly unknown[];

const offerView = {
  job_id: JOB,
  business_id: BUSINESS,
  job_type: { name: "Car lockout", icon: "car" },
  urgent: true,
  scheduled_at: null,
  sent_at: SENT,
  state: "open",
  area: "Brooklyn",
};

/** An offer of a database from before B898 says nothing about the money. */
const noMoney = { priceCents: null, keepPercent: null, keepCents: null, usualKeep: null };
const savedMoney = {
  price_cents: 15000,
  parts_cents: 0,
  tax_basis_points: null,
  job_percent: null,
  job_type_percent: null,
  tech_percent: 60,
  business_percent: 40,
  tech_owns: false,
  tech_shares_tax: false,
  usual: null,
};

const myOffers = [
  {
    ...offerView,
    address: "1 Main St",
    customer: { name: "Carla", phone: "+15551112222" },
    quoted_price_cents: 9500,
    tax_basis_points: null,
    notes: "Gate 42",
  },
  { ...offerView, job_id: NO_OFFER_JOB, business_id: OTHER_BUSINESS, area: null },
];

function sendAnswer(params: Params) {
  const techs = (params[2] as string[] | null) ?? [ANN, DAN];
  if (params[1] === ACCEPTED_JOB) return { outcome: "not_open" };
  if (params[1] === NOBODY_JOB) return { outcome: "no_techs" };
  if (techs.includes(EVE)) return { outcome: "bad_techs", tech_ids: [EVE] };
  const offers = techs.map((techId) => ({ tech_id: techId, sent_at: SENT, state: "open" }));
  return {
    outcome: "sent",
    job: jobAnswer("offered", null),
    offers,
    asked_tech_ids: offers.map((offer) => offer.tech_id),
    skipped: [],
  };
}

function assignAnswer(params: Params) {
  if (params[1] === ACCEPTED_JOB) return { outcome: "not_open" };
  if (params[2] === EVE) return { outcome: "bad_tech" };
  return {
    outcome: "assigned",
    job: jobAnswer("accepted", params[2] as string),
    tech_notified: params[2] !== OLIVE,
  };
}

function acceptAnswer(params: Params) {
  // As dispatch.my_offer raises for a tech who may no longer accept in the business.
  if (params[1] === REFUSED_JOB) throw dbRefused();
  if (params[1] === NO_OFFER_JOB) return { outcome: "not_found" };
  if (caller(params) === DAN) return { outcome: "taken" };
  const customer = { name: "Carla", phone: "+15551112222" };
  return { outcome: "accepted", job: jobAnswer("accepted", ANN), customer };
}

/** Answers like the dispatch functions, by name. Dan lost job c1 to Ann. */
const answers: Record<string, (params: Params) => unknown> = {
  send_offers: sendAnswer,
  assign_job: assignAnswer,
  offer_view: (params) =>
    params[1] === NO_OFFER_JOB ? { outcome: "not_found" } : { outcome: "found", offer: offerView },
  // B376: Ann has two open offers, in two businesses; the others have none.
  my_open_offers: (params) => (caller(params) === ANN ? myOffers : []),
  accept_offer: acceptAnswer,
  undo_accept: (params: Params) =>
    params[1] === JOB
      ? { outcome: "undone", offer: { ...offerView, money: savedMoney } }
      : { outcome: params[1] === ACCEPTED_JOB ? "too_late" : "not_found" },
  decline_offer: (params) => {
    if (params[1] === REFUSED_JOB) throw dbRefused();
    return { outcome: params[1] === ACCEPTED_JOB ? "answered" : "declined" };
  },
  // B115: Ann holds JOB; NO_OFFER_JOB is not hers; NOBODY_JOB is arrived.
  hand_back: (params) => {
    if (params[1] === NO_OFFER_JOB) return { outcome: "not_found" };
    if (params[1] === NOBODY_JOB) return { outcome: "illegal" };
    return { outcome: "handed_back" };
  },
  // Once-only routes (B16): a new key, and the saved answer.
  claim_idempotency_key: () => ({ outcome: "new" }),
  save_idempotency_answer: () => null,
};

/** The row a dispatch function answers. onceOnly reads the key claim as `claim`. */
function answerRow(text: string, params: Params) {
  const name = Object.keys(answers).find((key) => text.includes(key)) ?? "";
  const value = answers[name]?.(params);
  return name === "claim_idempotency_key" ? { claim: value } : { answer: value };
}

const EVENT_ID = "0193b6a0-7c00-7000-8000-0000000000e9";

function setup({ deliveryFails = false, lines = [] as string[] } = {}) {
  // The outbox (B76): add_event keeps the row, claim_events hands it out once, or fails.
  const waiting: unknown[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("add_event")) {
      const [businessId, name, occurredAt, payload] = params;
      waiting.push({
        id: EVENT_ID,
        business_id: businessId,
        name,
        occurred_at: occurredAt,
        payload: typeof payload === "string" ? JSON.parse(payload) : payload,
        attempts: 1,
      });
      return [{ answer: EVENT_ID, id: EVENT_ID, add_event: EVENT_ID }];
    }
    if (text.includes("claim_events")) {
      if (deliveryFails) throw new Error("outbox down");
      return waiting.splice(0);
    }
    if (text.includes("event_delivered") || text.includes("event_failed")) return [];
    return [answerRow(text, params)];
  });
  // The fake can't see the session's caller, so the tests pass it as an extra param.
  const app = createApp({
    logger: createLogger("warn", {}, (line) => lines.push(line)),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db: {
      ...db,
      asCaller: (userId, work) =>
        db.asCaller(userId, (query) =>
          work((text, params = []) => query(text, [...params, userId])),
        ),
    },
  });
  const call = (
    method: string,
    path: string,
    token: string | null,
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { call, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const inBusiness = { businessId: BUSINESS };

describe("POST /v1/jobs/{jobId}/offers", () => {
  it("given delivery fails during the request, when an owner sends offers, then the answer is still 201 with the offers", async () => {
    const { call, db } = setup({ deliveryFails: true });

    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", inBusiness);

    expect(response.status).toBe(201);
    const answer = (await response.json()) as { job: { status: string }; offers: unknown[] };
    expect(answer.job.status).toBe("offered");
    expect(answer.offers).toHaveLength(2);
    // The event was written with the send, and delivery was tried and failed.
    expect(db.calls.filter((c) => c.text.includes("add_event"))).toHaveLength(1);
    expect(db.calls.some((c) => c.text.includes("claim_events"))).toBe(true);
  });

  it("given an owner, when they post offers for a new job to two techs, then they get 201 with the job offered and two offers", async () => {
    const { call } = setup();
    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", {
      ...inBusiness,
      techIds: [ANN, DAN],
    });
    expect(response.status).toBe(201);
    const answer = (await response.json()) as { job: { status: string }; offers: unknown[] };
    expect(answer.job.status).toBe("offered");
    expect(answer.offers).toEqual([
      { techId: ANN, sentAt: "2026-12-14T00:20:00.123Z", state: "open" },
      { techId: DAN, sentAt: "2026-12-14T00:20:00.123Z", state: "open" },
    ]);
  });

  it("given an owner, when they post offers with no techIds, then the job is sent to all", async () => {
    const { call, db } = setup();
    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", inBusiness);
    expect(response.status).toBe(201);
    expect(db.calls[0]?.params.slice(0, 3)).toEqual([BUSINESS, JOB, null]);
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  it("given a bad tech id, when the owner posts offers, then the answer is 400 with techIds.<n> in details", async () => {
    const { call } = setup();
    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", {
      ...inBusiness,
      techIds: [ANN, EVE],
    });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).details).toEqual([
      { path: "techIds.1", message: "Not an active member who can accept jobs" },
    ]);
  });

  it("given an accepted job, when the owner posts offers or assign, then the answer is 409 job_not_open", async () => {
    const { call } = setup();
    const offers = await call("POST", `/v1/jobs/${ACCEPTED_JOB}/offers`, "olive", inBusiness);
    const assign = await call("POST", `/v1/jobs/${ACCEPTED_JOB}/assign`, "olive", {
      ...inBusiness,
      techId: ANN,
    });
    expect([offers.status, assign.status]).toEqual([409, 409]);
    expect((await errorOf(offers)).code).toBe("job_not_open");
    expect((await errorOf(assign)).code).toBe("job_not_open");
  });

  it("given no one else who can accept, when the owner posts offers to all, then the answer is 409 no_techs", async () => {
    const response = await setup().call(
      "POST",
      `/v1/jobs/${NOBODY_JOB}/offers`,
      "olive",
      inBusiness,
    );
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("no_techs");
  });

  it("given a tech, when they post offers or assign, then the answer is 403", async () => {
    const { call, db } = setup();
    const offers = await call("POST", `/v1/jobs/${JOB}/offers`, "ann", inBusiness);
    const assign = await call("POST", `/v1/jobs/${JOB}/assign`, "ann", {
      ...inBusiness,
      techId: ANN,
    });
    expect([offers.status, assign.status]).toEqual([403, 403]);
    expect(db.calls).toEqual([]);
  });
});

describe("dispatch routes in another business", () => {
  it("given a business the caller is not in, when they call any of these routes, then the answer is 404", async () => {
    const { call, db } = setup();
    const other = { businessId: OTHER_BUSINESS };
    const statuses = await Promise.all([
      call("POST", `/v1/jobs/${JOB}/offers`, "olive", other),
      call("POST", `/v1/jobs/${JOB}/assign`, "olive", { ...other, techId: ANN }),
      call("GET", `/v1/jobs/${JOB}/offer?businessId=${OTHER_BUSINESS}`, "ann"),
      call("POST", `/v1/jobs/${JOB}/accept`, "ann", other),
      call("POST", `/v1/jobs/${JOB}/decline`, "ann", other),
    ]);
    expect(statuses.map((response) => response.status)).toEqual([404, 404, 404, 404, 404]);
    expect(db.calls).toEqual([]);
  });

  it("given no token, when any of these routes is called, then the answer is 401", async () => {
    const { call } = setup();
    const statuses = await Promise.all([
      call("POST", `/v1/jobs/${JOB}/offers`, null, inBusiness),
      call("POST", `/v1/jobs/${JOB}/assign`, null, { ...inBusiness, techId: ANN }),
      call("GET", `/v1/jobs/${JOB}/offer?businessId=${BUSINESS}`, null),
      call("POST", `/v1/jobs/${JOB}/accept`, null, inBusiness),
      call("POST", `/v1/jobs/${JOB}/decline`, null, inBusiness),
    ]);
    expect(statuses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
  });
});

describe("the tech's offer", () => {
  it("given a tech with an open offer, when they get the offer, then the answer has no address, phone, notes or custom fields", async () => {
    const { call } = setup();
    const response = await call("GET", `/v1/jobs/${JOB}/offer?businessId=${BUSINESS}`, "ann");
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toMatch(/Main St|\+1555|Gate 42|Honda|address|phone|notes|customFields/);
    expect(JSON.parse(text)).toEqual({
      offer: {
        jobId: JOB,
        businessId: BUSINESS,
        jobType: { name: "Car lockout", icon: "car" },
        urgent: true,
        scheduledAt: null,
        sentAt: "2026-12-14T00:20:00.123Z",
        state: "open",
        area: "Brooklyn",
        ...noMoney,
      },
    });
  });

  it("given any route that answers a job, when it answers, then the job has stuck", async () => {
    const response = await setup().call("POST", `/v1/jobs/${JOB}/accept`, "ann", inBusiness);
    expect(((await response.json()) as { job: { stuck: unknown } }).job.stuck).toBe(false);
  });

  it("given a tech with an open offer, when they accept, then they get 200 with the full job and the customer's phone", async () => {
    const { call } = setup();
    const response = await call("POST", `/v1/jobs/${JOB}/accept`, "ann", inBusiness);
    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: unknown; customer: unknown };
    expect(answer.job).toMatchObject({
      status: "accepted",
      techId: ANN,
      address: "1 Main St, Austin",
    });
    expect(answer.customer).toEqual({ name: "Carla", phone: "+15551112222" });
  });

  it("given an offer someone else won, when the tech accepts, then the answer is 409 job_taken", async () => {
    const response = await setup().call("POST", `/v1/jobs/${JOB}/accept`, "dan", inBusiness);
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("job_taken");
  });

  it("given no offer, when a tech accepts or gets it, then the answer is 404", async () => {
    const { call } = setup();
    const accept = await call("POST", `/v1/jobs/${NO_OFFER_JOB}/accept`, "ann", inBusiness);
    const view = await call("GET", `/v1/jobs/${NO_OFFER_JOB}/offer?businessId=${BUSINESS}`, "ann");
    expect([accept.status, view.status]).toEqual([404, 404]);
  });

  it("given an open offer, when the tech declines, then the answer is 204; declining again is 409 offer_answered", async () => {
    const { call } = setup();
    const first = await call("POST", `/v1/jobs/${JOB}/decline`, "ann", inBusiness);
    const again = await call("POST", `/v1/jobs/${ACCEPTED_JOB}/decline`, "ann", inBusiness);
    expect(first.status).toBe(204);
    expect(again.status).toBe(409);
    expect((await errorOf(again)).code).toBe("offer_answered");
  });
});

// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361)
describe("answers from the offer push", () => {
  it("Given a tech who was disabled or removed, when they press Accept, then the API answers 404", async () => {
    const { call } = setup();

    // The token still names the business; the database reads the membership live and refuses.
    const response = await call("POST", `/v1/jobs/${REFUSED_JOB}/accept`, "ann", inBusiness);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("Given a tech who was disabled or removed, when they press Can't, then the API answers 404", async () => {
    const { call } = setup();

    const response = await call("POST", `/v1/jobs/${REFUSED_JOB}/decline`, "ann", inBusiness);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it.each(["accept", "decline"])(
    "Given a removed tech whose new token has no business, when they %s, then the route gate answers 403 no_business and the database is not asked",
    async (answer) => {
      const { call, db } = setup();

      const response = await call("POST", `/v1/jobs/${JOB}/${answer}`, "nobody", inBusiness);

      // The phone shows it as an offer that is no longer open (tech-job/offer-press.test.ts).
      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("no_business");
      expect(db.calls).toEqual([]);
    },
  );

  it("Given the database refuses an answer, when the API turns it into a 404, then the log line names the database's no, so a broken grant does not look like a gone offer", async () => {
    const lines: string[] = [];
    const { call } = setup({ lines });

    await call("POST", `/v1/jobs/${REFUSED_JOB}/accept`, "ann", inBusiness);
    await call("POST", `/v1/jobs/${NO_OFFER_JOB}/accept`, "ann", inBusiness);

    const [refused, gone] = lines
      .map((line) => JSON.parse(line))
      .filter((line) => line.message === "expected error");
    expect(refused).toMatchObject({ code: "not_found", causeCode: "42501" });
    expect(gone).toMatchObject({ code: "not_found" });
    expect(gone).not.toHaveProperty("causeCode");
  });
});

describe("POST /v1/jobs/{jobId}/assign", () => {
  it("given an owner, when they assign a job to a tech, then they get 200 with the job accepted and its techId", async () => {
    const response = await setup().call("POST", `/v1/jobs/${JOB}/assign`, "olive", {
      ...inBusiness,
      techId: DAN,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { status: "accepted", techId: DAN },
      techNotified: true,
    });
  });

  it("given a disabled tech, when the owner assigns a job to them, then the answer is 400 at techId", async () => {
    const response = await setup().call("POST", `/v1/jobs/${JOB}/assign`, "olive", {
      ...inBusiness,
      techId: EVE,
    });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).details).toEqual([
      { path: "techId", message: "Not an active member who can accept jobs" },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-14-2030-calendar
// The overlap rule itself (touching ends, done jobs) lives in dispatch.assign_job
// (supabase/tests/calendar.sql). These tests check the route's 409 and the "anyway" flag.
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKES_OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";

const overlapCallers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.assign", "job.view_all"] } },
};

const assignedJob = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: CARLA,
  job_type_id: TYPE,
  status: "accepted",
  tech_id: MIKE,
  address: "1 Main St",
  scheduled_at: "2026-12-14T22:00:00+00:00",
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-14T15:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
};

/** Answers like dispatch.assign_job: Mike is busy unless the owner said "anyway" (4th param). */
function overlapSetup() {
  const db = createFakeDb((_text, params) => {
    if (params[3] === true) {
      return [{ answer: { outcome: "assigned", job: assignedJob, tech_notified: true } }];
    }
    return [{ answer: { outcome: "tech_busy", busy_job_ids: [MIKES_OTHER_JOB] } }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = overlapCallers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const assign = (body: Record<string, unknown>) =>
    app.request(`/v1/jobs/${JOB}/assign`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify({ businessId: BUSINESS, techId: MIKE, ...body }),
    });
  return { assign, db };
}

describe("POST /v1/jobs/{jobId}/assign over another job", () => {
  it("given Mike holds an accepted job 16:30 to 17:30, when the owner assigns him a job 17:00 for 60 min, then the answer is 409 `tech_busy` with the busy job id in `details` (path `busyJobIds`)", async () => {
    const { assign, db } = overlapSetup();

    const response = await assign({});

    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect(error.code).toBe("tech_busy");
    expect(error.details).toEqual([{ path: "busyJobIds", message: MIKES_OTHER_JOB }]);
    expect(db.calls[0]?.text).toContain("dispatch.assign_job($1, $2, $3, $4)");
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB, MIKE, false]);
  });

  it("given the same, when the owner assigns again with `allowOverlap` true, then the job is assigned to Mike", async () => {
    const { assign, db } = overlapSetup();

    const response = await assign({ allowOverlap: true });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { job: unknown }).job).toMatchObject({
      status: "accepted",
      techId: MIKE,
    });
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB, MIKE, true]);
  });
});

describe("availability (B75)", () => {
  it("given a business the caller is not in, when they get or put availability, then 404", async () => {
    const { call, db } = setup();

    const read = await call("GET", `/v1/availability?businessId=${OTHER_BUSINESS}`, "ann");
    const change = await call("PUT", "/v1/availability", "ann", {
      businessId: OTHER_BUSINESS,
      available: false,
    });

    expect([read.status, change.status]).toEqual([404, 404]);
    // "Not found" from the member check, not "No such route".
    for (const answer of [read, change]) {
      expect(await errorOf(answer)).toMatchObject({ code: "not_found", message: "Not found" });
    }
    expect(db.calls).toHaveLength(0);
  });

  it("given a person without job.accept, when they get or put availability, then 403 permission_denied", async () => {
    const { call, db } = setup();

    const read = await call("GET", `/v1/availability?businessId=${BUSINESS}`, "hal");
    const change = await call("PUT", "/v1/availability", "hal", {
      ...inBusiness,
      available: false,
    });

    expect([read.status, change.status]).toEqual([403, 403]);
    expect((await errorOf(read)).code).toBe("permission_denied");
    expect((await errorOf(change)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-15-1025-hand-back (B115). The real database: hand-back.routes.db.test.ts
describe("POST /v1/jobs/{jobId}/hand-back", () => {
  const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";
  /** Sends a hand-back with an Idempotency-Key, as the app does. */
  const handBack = (
    call: ReturnType<typeof setup>["call"],
    token: string,
    jobId: string,
    body: unknown,
  ) => call("POST", `/v1/jobs/${jobId}/hand-back`, token, body, { "idempotency-key": KEY });

  it("given a tech who accepted a job, when they hand it back with a reason, then they get 204 and the trimmed reason is sent to the database", async () => {
    const { call, db } = setup();

    const response = await handBack(call, "ann", JOB, { ...inBusiness, reason: "  Flat tire  " });

    expect(response.status, await response.clone().text()).toBe(204);
    const sent = db.calls.find((one) => one.text.includes("hand_back"));
    expect(sent?.params.slice(0, 3)).toEqual([BUSINESS, JOB, "Flat tire"]);
  });

  it("given a tech who arrived, when they hand the job back, then they get 409 `illegal_status_change`", async () => {
    const { call } = setup();

    const response = await handBack(call, "ann", NOBODY_JOB, {
      ...inBusiness,
      reason: "Flat tire",
    });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it("given a tech, when they hand back another tech's job in the same business, then they get 404", async () => {
    const { call } = setup();

    const response = await handBack(call, "ann", NO_OFFER_JOB, {
      ...inBusiness,
      reason: "Flat tire",
    });

    expect(response.status).toBe(404);
    // "Not found" from the database's answer, not "No such route".
    expect(await errorOf(response)).toMatchObject({ code: "not_found", message: "Not found" });
  });

  it.each([
    ["empty", ""],
    ["only spaces", "   "],
    ["longer than 300 characters", "x".repeat(301)],
  ])(
    "given a reason that is %s, when the tech hands back, then they get 400 `validation_failed` and the job is unchanged",
    async (_name, reason) => {
      const { call, db } = setup();

      const response = await handBack(call, "ann", JOB, {
        ...inBusiness,
        reason,
      });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls.filter((one) => one.text.includes("hand_back"))).toEqual([]);
    },
  );

  it("given a person without `job.accept`, when they hand back, then they get 403 `permission_denied`", async () => {
    const { call, db } = setup();

    const response = await handBack(call, "hal", JOB, {
      ...inBusiness,
      reason: "Flat tire",
    });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given a person in business A, when they hand back a job of business B, then they get 404", async () => {
    const { call, db } = setup();

    const response = await handBack(call, "ann", JOB, {
      businessId: OTHER_BUSINESS,
      reason: "Flat tire",
    });

    expect(response.status).toBe(404);
    expect(await errorOf(response)).toMatchObject({ code: "not_found", message: "Not found" });
    expect(db.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-15-1140-offer-area (Offer area, Offer distance, Permissions)
// The job's point, as dispatch.offer_point answers it: {outcome: found, point: {lat, lng} | null}
// or {outcome: not_found}, the point only while the caller's offer is open. Ann's offer for JOB is
// open, Dan's was taken, Eve declined (so not found for them); ACCEPTED_JOB has no place;
// NO_OFFER_JOB is no offer of hers.
const JOB_POINT = { lat: 40.6635, lng: -73.9826 };
const AREA_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const ZIP_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";

// The token still lists the business, but the person was removed: the database refuses.
const REFUSED_JOB = "0193b6a0-7c00-7000-8000-0000000000c7";

// B209: Ann used all 10 measures of her offer for CAPPED_JOB (counted in the database).
const CAPPED_JOB = "0193b6a0-7c00-7000-8000-0000000000c8";

function offerPointAnswer(params: Params) {
  if (params[1] === REFUSED_JOB) throw dbRefused();
  if (params[1] === CAPPED_JOB) return { outcome: "rate_limited" };
  if (params[1] === NO_OFFER_JOB) return { outcome: "not_found" };
  if (caller(params) === DAN || caller(params) === EVE) return { outcome: "not_found" };
  if (params[1] === ACCEPTED_JOB) return { outcome: "found", point: null };
  return { outcome: "found", point: JOB_POINT };
}

/** Like setup, with offer_point and an offer_view per job, and the log lines kept. */
function measureSetup(extraCallers: Record<string, Caller> = {}, deps: Partial<AppDeps> = {}) {
  const lines: string[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("offer_point")) return [{ answer: offerPointAnswer(params) }];
    if (text.includes("offer_view")) {
      if (params[1] === NO_OFFER_JOB) return [{ answer: { outcome: "not_found" } }];
      const area = params[1] === AREA_JOB ? "Brooklyn" : params[1] === ZIP_JOB ? "11215" : null;
      // A database that leaked the place's details must still not reach the phone.
      const leaked = { address: "412 7th Ave", unit: "Apt 3", street: "7th Ave", ...JOB_POINT };
      return [{ answer: { outcome: "found", offer: { ...offerView, ...leaked, area } } }];
    }
    return [];
  });
  const everyone = { ...callers, ...extraCallers };
  const app = createApp({
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = everyone[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db: {
      ...db,
      asCaller: (userId, work) =>
        db.asCaller(userId, (query) =>
          work((text, params = []) => query(text, [...params, userId])),
        ),
    },
    ...deps,
  });
  const measure = (jobId: string, from: unknown, token = "ann", businessId = BUSINESS) =>
    app.request(`/v1/jobs/${jobId}/offer/distance`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ businessId, from }),
    });
  const getOffer = (jobId: string, token = "ann") =>
    app.request(`/v1/jobs/${jobId}/offer?businessId=${BUSINESS}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { measure, getOffer, db, lines };
}

// 0.03 degrees of latitude north of the job: 3958.8 * 0.03 * pi / 180 = 2.07 mi, so 2 in 0.5 steps.
const NEAR = { lat: 40.6935, lng: -73.9826 };

describe("GET /v1/jobs/{jobId}/offer area", () => {
  it("Given an open offer for a job with a place, when the tech gets the offer, then `area` is the city", async () => {
    const { getOffer } = measureSetup();

    const response = await getOffer(AREA_JOB);

    expect(response.status).toBe(200);
    expect(((await response.json()) as { offer: { area: unknown } }).offer.area).toBe("Brooklyn");
  });

  it("Given a place with no city, when the tech gets the offer, then `area` is the ZIP", async () => {
    const { getOffer } = measureSetup();

    const response = await getOffer(ZIP_JOB);

    expect(((await response.json()) as { offer: { area: unknown } }).offer.area).toBe("11215");
  });

  it("Given a job with no place, when the tech gets the offer, then `area` is null", async () => {
    const { getOffer } = measureSetup();

    const response = await getOffer(JOB);

    const offer = ((await response.json()) as { offer: Record<string, unknown> }).offer;
    expect(offer).toHaveProperty("area", null);
  });

  it("Given any offer, when the tech gets it, then the answer has no street, unit, lat or lng", async () => {
    const { getOffer } = measureSetup();

    const response = await getOffer(AREA_JOB);

    const text = await response.text();
    expect(Object.keys((JSON.parse(text) as { offer: object }).offer).sort()).toEqual([
      "area",
      "businessId",
      "jobId",
      "jobType",
      "keepCents",
      "keepPercent",
      "priceCents",
      "scheduledAt",
      "sentAt",
      "state",
      "urgent",
      "usualKeep",
    ]);
    expect(text).not.toMatch(/7th Ave|Apt 3|40\.66|73\.98|street|unit|"lat"|"lng"/);
  });
});

describe("POST /v1/jobs/{jobId}/offer/distance", () => {
  it("Given an open offer for a job with a place, when the tech sends their position, then `miles` is the straight-line distance rounded to 0.5", async () => {
    const { measure, db } = measureSetup();

    const response = await measure(JOB, NEAR);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ miles: 2 });
    const asked = db.calls.find((call) => call.text.includes("offer_point"));
    expect(asked?.params.slice(0, 2)).toEqual([BUSINESS, JOB]);
    expect(asked?.userId).toBe(ANN);
  });

  it("Given the tech at the job's point, when they measure, then `miles` is 0", async () => {
    const { measure } = measureSetup();

    const response = await measure(JOB, JOB_POINT);

    expect(await response.json()).toEqual({ miles: 0 });
  });

  it("Given a job with no place, when the tech measures, then `miles` is null", async () => {
    const { measure } = measureSetup();

    const response = await measure(ACCEPTED_JOB, NEAR);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ miles: null });
  });

  it.each([
    [{ lat: 90.1, lng: -73.9826 }, "from.lat"],
    [{ lat: -90.1, lng: -73.9826 }, "from.lat"],
    [{ lat: 40.6935, lng: 180.1 }, "from.lng"],
    [{ lat: 40.6935, lng: -180.1 }, "from.lng"],
  ])(
    "Given a position out of range (%o), when the tech measures, then the answer is 400 at `from.lat` or `from.lng`",
    async (from, path) => {
      const { measure, db } = measureSetup();

      const response = await measure(JOB, from);

      expect(response.status).toBe(400);
      const error = await errorOf(response);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((detail) => detail.path)).toEqual([path]);
      expect(db.calls).toEqual([]);
    },
  );

  it("Given a measure request, when it is logged, then the log has no lat or lng", async () => {
    const { measure, lines } = measureSetup();

    const response = await measure(JOB, NEAR);

    expect(response.status).toBe(200);
    expect(lines.length).toBeGreaterThan(0);
    expect(withoutTimes(lines)).not.toMatch(/40\.69|40\.66|73\.98|"lat"|"lng"|"from"/);
  });
});

describe("POST /v1/jobs/{jobId}/offer/distance permissions", () => {
  it("Given a tech with no offer for the job, when they get the offer or measure, then the answer is 404", async () => {
    const { measure, getOffer } = measureSetup();

    const measured = await measure(NO_OFFER_JOB, NEAR);
    const viewed = await getOffer(NO_OFFER_JOB);

    expect([measured.status, viewed.status]).toEqual([404, 404]);
    expect((await errorOf(measured)).code).toBe("not_found");
  });

  it.each([
    ["who declined", "eve"],
    ["whose offer was taken", "dan"],
  ])(
    "Given a tech %s, when they measure, then the answer is 404 `not_found` (miles only while the offer is open)",
    async (_name, token) => {
      const { measure } = measureSetup({
        eve: { userId: EVE, businesses: { [BUSINESS]: ["job.accept"] } },
      });

      const response = await measure(JOB, NEAR, token);

      expect(response.status).toBe(404);
      const text = await response.text();
      expect((JSON.parse(text) as ApiError).error.code).toBe("not_found");
      expect(text).not.toMatch(/40\.66|73\.98|"lat"|"lng"|miles/);
    },
  );

  it("Given a business the caller is not in, when they measure, then the answer is 404", async () => {
    const { measure, db } = measureSetup();

    const response = await measure(JOB, NEAR, "ann", OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("Given a business the caller is not in (the database refuses with 42501), when they measure, then the answer is 404", async () => {
    const { measure } = measureSetup();

    const response = await measure(REFUSED_JOB, NEAR);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("Given an owner without `job.accept` rights in a business (a role with it removed), when they measure, then the answer is 403", async () => {
    const { measure, db } = measureSetup({
      boss: {
        userId: "0193b6a0-7c00-7000-8000-0000000000a6",
        businesses: {
          [BUSINESS]: ["job.assign", "job.create", "job.view_all", "customer.view"],
        },
      },
    });

    const response = await measure(JOB, NEAR, "boss");

    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });
});

describe("POST /v1/jobs/{jobId}/offer/distance rate limit", () => {
  it("Given a tech who measured one job 10 times this hour, when they measure it again, then the answer is 429 `rate_limited` and the database is not asked", async () => {
    const { measure, db } = measureSetup();
    for (let i = 0; i < 10; i += 1) expect((await measure(JOB, NEAR)).status).toBe(200);
    const asked = db.calls.length;

    const response = await measure(JOB, NEAR);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(db.calls.length).toBe(asked);
  });

  // B178: spec agent-os/specs/2026-12-15-1948-shared-rate-limits ("Per-route limits move to the shared store").
  it("Given the measure limit (10 per user and job per hour), when it runs on the shared store, then its route tests pass unchanged (two API instances share one count)", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = measureSetup({}, { rateLimits });
    const second = measureSetup({}, { rateLimits });
    for (let i = 0; i < 5; i += 1) expect((await first.measure(JOB, NEAR)).status).toBe(200);
    for (let i = 0; i < 5; i += 1) expect((await second.measure(JOB, NEAR)).status).toBe(200);
    const asked = first.db.calls.length;

    const response = await first.measure(JOB, NEAR);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(first.db.calls.length).toBe(asked);
  });

  it("Given a tech at the limit for one job, when they or another tech measure a different job or the same job, then each has their own count", async () => {
    const { measure } = measureSetup();
    for (let i = 0; i < 10; i += 1) await measure(JOB, NEAR);

    const otherJob = await measure(ACCEPTED_JOB, NEAR);
    const otherTech = await measure(JOB, NEAR, "dan");

    expect(otherJob.status).toBe(200);
    expect(otherTech.status).toBe(404);
  });
});

// Spec: agent-os/specs/2026-12-15-2210-offer-place-hardening ("Distance cap (API)").
describe("POST /v1/jobs/{jobId}/offer/distance cap per offer life (B209)", () => {
  it("Given `dispatch.offer_point` answers `rate_limited`, when the tech measures, then the answer is 429 `rate_limited` and the body has no `miles`", async () => {
    const { measure } = measureSetup();

    const response = await measure(CAPPED_JOB, NEAR);

    expect(response.status).toBe(429);
    const text = await response.text();
    expect((JSON.parse(text) as ApiError).error.code).toBe("rate_limited");
    expect(text).not.toMatch(/miles|40\.66|73\.98|"lat"|"lng"/);
  });

  it("Given a capped measure, when it is logged, then the log has no lat or lng", async () => {
    const { measure, lines } = measureSetup();

    const response = await measure(CAPPED_JOB, NEAR);

    expect(response.status).toBe(429);
    expect(lines.length).toBeGreaterThan(0);
    expect(withoutTimes(lines)).not.toMatch(/40\.69|40\.66|73\.98|"lat"|"lng"|"from"/);
  });
});

// A log time like "22:12:40.661Z" would match the 40.66 coordinate, so drop times before checking.
function withoutTimes(lines: string[]): string {
  return lines.join("\n").replace(/"time":"[^"]*"/g, '"time":""');
}

// Spec: agent-os/specs/2026-12-22-1805-open-offers
// Which offers are open, their order and businesses live in dispatch.my_open_offers
// (supabase/tests/open_offers.sql). These tests check the route.
describe("GET /v1/my-offers (B376)", () => {
  it("given two open offers, then the API lists them with type, time, area and sent time, and no address, phone, customer name or price", async () => {
    const { call } = setup();

    const response = await call("GET", "/v1/my-offers", "ann");

    expect(response.status).toBe(200);
    const first = {
      jobId: JOB,
      businessId: BUSINESS,
      jobType: { name: "Car lockout", icon: "car" },
      urgent: true,
      scheduledAt: null,
      sentAt: "2026-12-14T00:20:00.123Z",
      state: "open",
      area: "Brooklyn",
      ...noMoney,
    };
    expect(await response.json()).toEqual({
      offers: [first, { ...first, jobId: NO_OFFER_JOB, businessId: OTHER_BUSINESS, area: null }],
    });
  });

  it("given no open offer, then the list is empty, also for a person in no business", async () => {
    const { call } = setup();

    const responses = [
      await call("GET", "/v1/my-offers", "dan"),
      await call("GET", "/v1/my-offers", "nobody"),
    ];

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    for (const response of responses) expect(await response.json()).toEqual({ offers: [] });
  });

  it("given no sign in, then the answer is 401", async () => {
    const { call, db } = setup();

    const response = await call("GET", "/v1/my-offers", null);

    expect(response.status).toBe(401);
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B898)
describe("POST /v1/jobs/{jobId}/accept/undo", () => {
  const undo = (job: string, who: string, body: unknown = inBusiness) =>
    setup().call("POST", `/v1/jobs/${job}/accept/undo`, who, body);

  it("Given Take it a moment ago, when undo is sent, then the offer is back, with what the tech keeps", async () => {
    const response = await undo(JOB, "ann");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      offer: { jobId: JOB, state: "open", priceCents: 15000, keepPercent: 60, keepCents: 9000 },
    });
  });

  it("Given 30 seconds passed or the tech is on the way, then 409 undo_too_late", async () => {
    const response = await undo(ACCEPTED_JOB, "ann");

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "undo_too_late" } });
  });

  it("Given a job the caller did not take, then 404", async () => {
    expect((await undo(NO_OFFER_JOB, "ann")).status).toBe(404);
  });
});
