import { type ApiError, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import {
  createFakeMapsProvider,
  type MapsProvider,
  MapsUnavailable,
} from "../../../../integrations/maps";
import { createFakeDb, dbRefused, type FakeDbCall } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OPEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c0";
const TAKEN = "0193b6a0-7c00-7000-8000-0000000000c9";
// B62: a replay of a job already made (same id): create_job answers existing.
const REPLAY = "0193b6a0-7c00-7000-8000-0000000000c8";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
const BUSY_PHONE = "+15550009999";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create", "customer.view"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

/** Options for one test app (B207): the maps fake, captured log lines, a refused live check. */
interface SetupOptions {
  maps?: MapsProvider;
  lines?: string[];
  liveCheckRefused?: boolean;
}

const savedCustomer = (phone: unknown) => ({
  id: CARLA,
  business_id: BUSINESS,
  phone,
  name: "Carla",
  last_address: "1 Main St",
  job_count: 1,
  email: null,
  company: null,
  properties: [],
});

const createdOrReplay = (id: unknown) => (id === REPLAY ? "existing" : "created");

/** What the calls after jobs.create_job answer, or undefined for any other call. */
function savedAfterCreate(text: string, params: readonly unknown[]) {
  // B62: jobs.save_place answers {outcome: saved | not_found}.
  if (text.includes("save_place")) return { outcome: "saved" };
  // B124: jobs.save_customer_email answers {outcome: saved, customer} with the saved email.
  if (text.includes("save_customer_email")) {
    return { outcome: "saved", customer: { ...savedCustomer("+15551234567"), email: params[2] } };
  }
  return undefined;
}

/** What jobs.job_type_for_job, jobs.create_job and the saves after it answer. */
function answerJobs(text: string, params: readonly unknown[]) {
  const saved = savedAfterCreate(text, params);
  if (saved) return [{ answer: saved }];
  if (text.includes("job_type_for_job")) {
    if (params[1] !== TYPE) return [{ answer: { outcome: "not_found" } }];
    const fields = [{ key: "car_make", label: "Car make", type: "text", required: true }];
    return [{ answer: { outcome: "found", fields } }];
  }
  // Like the database: more than 5 minutes before now is refused.
  if (typeof params[6] === "string" && Date.parse(params[6]) < Date.now() - 5 * 60_000) {
    return [{ answer: { outcome: "scheduled_in_past" } }];
  }
  if (params[0] === TAKEN) return [{ answer: { outcome: "id_taken" } }];
  if (params[2] === BUSY_PHONE && params[12] === false) {
    return [{ answer: { outcome: "open_job_exists", open_job_ids: [OPEN_JOB] } }];
  }
  const job = {
    id: params[0],
    business_id: params[1],
    number: 1001,
    customer_id: CARLA,
    job_type_id: params[5],
    status: "new",
    tech_id: null,
    address: params[4],
    scheduled_at: null,
    urgent: params[7],
    quoted_price_cents: null,
    tax_basis_points: null,
    lead_source: null,
    notes: null,
    custom_fields: JSON.parse(String(params[11])),
    created_at: "2026-12-13T22:30:00+00:00",
    stuck: false,
    // B143: create_job's last argument, or the job type's length (Rekey, 60) when null.
    duration_minutes: params[13] ?? 60,
  };
  return [
    { answer: { outcome: createdOrReplay(params[0]), job, customer: savedCustomer(params[2]) } },
  ];
}

/** B29: the live job.create check before a paid maps call; refused throws like the database. */
function liveCheck(refused: boolean | undefined) {
  if (refused) throw dbRefused();
  return [{ check_job_create: null }];
}

/** B226: before a paid lookup, the job id is free (TAKEN is used) and no pick is remembered. */
function placeChecks(text: string, params: readonly unknown[]) {
  if (text.includes("job_id_state")) return [{ state: params[1] === TAKEN ? "taken" : "free" }];
  if (text.includes("picked_place")) return [{ pick: null }];
  // B678: the check before each paid lookup.
  if (text.includes("billing.take")) return [{ answer: { outcome: "taken" } }];
  return undefined;
}

/** A database that answers like jobs.job_type_for_job and jobs.create_job. */
function setup(options: SetupOptions = {}) {
  const db = createFakeDb((text, params) =>
    text.includes("check_job_create")
      ? liveCheck(options.liveCheckRefused)
      : (placeChecks(text, params) ?? answerJobs(text, params)),
  );
  // Which asCaller transaction each call ran in, so a test can see two calls share one.
  const transactionOf: { text: string; transaction: number }[] = [];
  let transactions = 0;
  const { lines } = options;
  const app = createApp({
    logger: lines ? createLogger("debug", {}, (line) => lines.push(line)) : createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    ...(options.maps ? { maps: options.maps } : {}),
    db: {
      ...db,
      asCaller: (userId, work) => {
        const transaction = ++transactions;
        return db.asCaller(userId, (query) =>
          work((text, params) => {
            transactionOf.push({ text, transaction });
            return query(text, params);
          }),
        );
      },
    },
  });
  const post = (payload: unknown, token: string | null = "olive") =>
    app.request("/v1/jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  // B207: suggest shares the per-caller address limit with create and edit lookups.
  const suggest = (text: string) =>
    app.request("/v1/addresses/suggest", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify({
        businessId: BUSINESS,
        text,
        sessionToken: "0193b6a0-7c00-7000-8000-0000000000aa",
      }),
    });
  return { post, suggest, db, transactionOf };
}

const body = {
  id: JOB,
  businessId: BUSINESS,
  phone: "(555) 123-4567",
  address: "1 Main St",
  jobTypeId: TYPE,
  customFields: { car_make: "Honda" },
};
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/jobs", () => {
  it("given any route that answers a job, when it answers, then the job has stuck", async () => {
    const answer = (await (await setup().post(body)).json()) as { job: { stuck: unknown } };
    expect(answer.job.stuck).toBe(false);
  });

  it("given an owner and a valid body, when they post a job, then they get 201 with the job (status new) and its customer", async () => {
    const response = await setup().post(body);
    expect(response.status).toBe(201);
    const answer = (await response.json()) as { job: { status: string }; customer: unknown };
    expect(answer.job).toMatchObject({ id: JOB, status: "new", address: "1 Main St" });
    expect(answer.customer).toMatchObject({ id: CARLA, pastJobCount: 1 });
  });

  it('given a phone typed as "(555) 123-4567", when the job is created, then the customer is saved as "+15551234567"', async () => {
    const { post, db } = setup();
    await post(body);
    const create = db.calls.find((call) => call.text.includes("create_job"));
    expect(create?.params[2]).toBe("+15551234567");
    expect(create?.userId).toBe(OLIVE);
  });

  it("given no phone, no address or no job type, when the job is posted, then the answer is 400 with each missing field in details", async () => {
    const response = await setup().post({ id: JOB, businessId: BUSINESS });
    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path).sort()).toEqual([
      "address",
      "jobTypeId",
      "phone",
    ]);
  });

  it("given a required custom field left out, when the job is posted, then the answer is 400 with customFields.<key> in details", async () => {
    const { post, db } = setup();
    const response = await post({ ...body, customFields: {} });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).details).toEqual([
      { path: "customFields.car_make", message: "Required" },
    ]);
    expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(false);
  });

  it("given a job type not in the business, when the job is posted, then the answer is 400 with jobTypeId in details", async () => {
    const response = await setup().post({ ...body, jobTypeId: OPEN_JOB });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).details).toEqual([
      { path: "jobTypeId", message: "Unknown job type" },
    ]);
  });

  it("given a phone with an open job, when the job is posted without allowOpenJob, then the answer is 409 open_job_exists with the open job ids in details", async () => {
    const response = await setup().post({ ...body, phone: BUSY_PHONE });
    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect(error.code).toBe("open_job_exists");
    expect(error.details).toEqual([{ path: "openJobIds", message: OPEN_JOB }]);
  });

  it("given a phone with an open job, when the job is posted with allowOpenJob true, then the answer is 201", async () => {
    const response = await setup().post({ ...body, phone: BUSY_PHONE, allowOpenJob: true });
    expect(response.status).toBe(201);
  });

  it("given a negative quoted price, when the job is posted, then the answer is 400 with quotedPriceCents in details", async () => {
    const response = await setup().post({ ...body, quotedPriceCents: -100 });
    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.map((detail) => detail.path)).toEqual([
      "quotedPriceCents",
    ]);
  });

  it("given a quoted price above MAX_QUOTED_PRICE_CENTS (or past the database integer), when the job is posted, then the answer is 400 with quotedPriceCents in details", async () => {
    for (const quotedPriceCents of [MAX_QUOTED_PRICE_CENTS + 1, 2_147_483_648]) {
      const response = await setup().post({ ...body, quotedPriceCents });
      expect(response.status).toBe(400);
      expect((await errorOf(response)).details?.map((detail) => detail.path)).toEqual([
        "quotedPriceCents",
      ]);
    }
  });

  it("given an id another business used, when the job is posted, then the answer is 409 job_id_taken", async () => {
    const response = await setup().post({ ...body, id: TAKEN });
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("job_id_taken");
  });

  it("given a tech, when they post a job, then the answer is 403", async () => {
    const { post, db } = setup();
    const response = await post(body, "ann");
    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they post a job in it, then the answer is 404", async () => {
    const { post, db } = setup();
    const response = await post({ ...body, businessId: OTHER_BUSINESS });
    expect(response.status).toBe(404);
    expect(db.calls).toEqual([]);
  });

  it("given a body with scheduledAt more than 5 minutes ago, when POST /v1/jobs is called, then it answers 400 validation_failed with details scheduledAt Pick a time later than now", async () => {
    const scheduledAt = new Date(Date.now() - 6 * 60_000).toISOString();

    const response = await setup().post({ ...body, scheduledAt });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual([{ path: "scheduledAt", message: "Pick a time later than now" }]);
  });

  it("given a person without job.create, when they send a past scheduledAt, then they get 403 permission_denied", async () => {
    const scheduledAt = new Date(Date.now() - 60 * 60_000).toISOString();

    const response = await setup().post({ ...body, scheduledAt }, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
  });

  it("given owner A, when they send a past scheduledAt for business B, then they get 404 not_found", async () => {
    const scheduledAt = new Date(Date.now() - 60 * 60_000).toISOString();

    const response = await setup().post({ ...body, businessId: OTHER_BUSINESS, scheduledAt });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given no token, when a job is posted, then the answer is 401", async () => {
    expect((await setup().post(body, null)).status).toBe(401);
  });
});

// B155, spec agent-os/specs/2026-12-15-0552-job-number, section "Answers": the job number on the
// create, board and search answers. Database door: jobs.job_answer, jobs.board_row and the items
// of jobs.search_jobs each carry a `number` key. Own callers: the board needs job.view_all.
const numberCallers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all", "job.create", "customer.view"] },
  },
};

function appOn(answer: (text: string) => Record<string, unknown>) {
  const db = createFakeDb((text) => [{ answer: answer(text) }]);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = numberCallers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const send = (path: string, init: RequestInit = {}) =>
    app.request(path, {
      ...init,
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
    });
  return { send };
}

const numberOf = (value: unknown) => (value as { number?: unknown }).number;

describe("job number in the answers", () => {
  it("given an owner, when they create a job, then the answer's job carries its number", async () => {
    const { send } = appOn((text) => {
      if (text.includes("job_type_for_job")) {
        return { outcome: "found", fields: [] };
      }
      return {
        outcome: "created",
        job: {
          id: JOB,
          business_id: BUSINESS,
          customer_id: CARLA,
          job_type_id: TYPE,
          number: 1001,
          status: "new",
          tech_id: null,
          address: "1 Main St",
          scheduled_at: null,
          urgent: false,
          quoted_price_cents: null,
          tax_basis_points: null,
          lead_source: null,
          notes: null,
          custom_fields: {},
          created_at: "2026-12-13T22:30:00+00:00",
          stuck: false,
          duration_minutes: 60,
        },
        customer: {
          id: CARLA,
          business_id: BUSINESS,
          phone: "+15551234567",
          name: "Carla",
          last_address: "1 Main St",
          job_count: 1,
          email: null,
          company: null,
          properties: [],
        },
      };
    });

    const response = await send("/v1/jobs", {
      method: "POST",
      body: JSON.stringify({
        id: JOB,
        businessId: BUSINESS,
        phone: "(555) 123-4567",
        address: "1 Main St",
        jobTypeId: TYPE,
        customFields: {},
      }),
    });

    expect(response.status).toBe(201);
    const answer = (await response.json()) as { job: unknown };
    expect(numberOf(answer.job)).toBe(1001);
  });

  it("given an owner, when they read the board, then every job row carries its number", async () => {
    const boardRow = (id: string, number: number) => ({
      id,
      number,
      customer_name: null,
      status: "offered",
      urgent: false,
      scheduled_at: null,
      job_type: { name: "Car lockout", icon: "car" },
      tech_id: null,
      tech_name: null,
      since: "2026-12-14T15:00:00+00:00",
      offered_to: 0,
      amount_cents: null,
    });
    const { send } = appOn(() => ({
      time_zone: "America/New_York",
      day: "2026-12-14",
      open_now: [boardRow(JOB, 1042)],
      today: [boardRow("0193b6a0-7c00-7000-8000-0000000000c2", 1043)],
      closed: [],
      revenue_cents: 0,
      needs_you: [],
      needs_you_count: 0,
      unpaid: null,
      coming_up: { jobs: [], count: 0 },
      techs: [],
      totals: { jobs: 0, done: 0, in_progress: 0, booked_cents: 0, techs_owe_cents: null },
      settle_up_on: "2026-12-18",
    }));

    const response = await send(`/v1/board?businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    const board = (await response.json()) as { openNow: unknown[]; today: unknown[] };
    expect([...board.openNow, ...board.today].map(numberOf)).toEqual([1042, 1043]);
  });

  it("given an owner, when they search the job list, then every item carries its number", async () => {
    const item = (id: string, number: number) => ({
      id,
      business_id: BUSINESS,
      number,
      status: "new",
      urgent: false,
      job_type: { name: "Car lockout", icon: "car" },
      customer_id: CARLA,
      customer_name: "Maria Lopez",
      address: "2100 Ross Ave",
      tech_id: null,
      tech_name: null,
      start: "2026-12-14T19:00:00.123456+00:00",
      closed_at: null,
      amount_cents: null,
      payment_method: null,
      unpaid_invoice: null,
      quoted_price_cents: null,
      tax_basis_points: null,
      notes: null,
    });
    const { send } = appOn(() => ({
      items: [item(JOB, 1042), item("0193b6a0-7c00-7000-8000-0000000000c2", 10420)],
      totals: [],
    }));

    const response = await send("/v1/jobs/search", {
      method: "POST",
      body: JSON.stringify({ q: "#1042" }),
    });

    expect(response.status).toBe(200);
    const page = (await response.json()) as { items: unknown[] };
    expect(page.items.map(numberOf)).toEqual([1042, 10420]);
  });
});

// B65 job percent. Spec: agent-os/specs/2026-12-15-0628-job-percent
const BOSS = "0193b6a0-7c00-7000-8000-0000000000a5";
const CAL = "0193b6a0-7c00-7000-8000-0000000000c0";
const GONE_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
const DONE_JOB = "0193b6a0-7c00-7000-8000-0000000000d1";
const CANCELED_JOB = "0193b6a0-7c00-7000-8000-0000000000d2";
const NO_SUCH_JOB = "0193b6a0-7c00-7000-8000-0000000000d9";
const percentCallers: Record<string, Caller> = {
  boss: { userId: BOSS, businesses: { [BUSINESS]: ["team.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.close"] } },
  cal: { userId: CAL, businesses: {} },
  // A token issued before the business was removed still lists it.
  gone: { userId: BOSS, businesses: { [GONE_BUSINESS]: ["team.manage"] } },
};

/** A database that answers like jobs.set_job_percent(business, job, percent) and keeps the percent. */
function percentSetup() {
  const saved = new Map<string, number | null>();
  const db = createFakeDb((text, params) => {
    if (!text.includes("set_job_percent")) return [{}];
    const [business, job, percent] = params as [string, string, number | null];
    if (business === GONE_BUSINESS) throw dbRefused();
    if (job === NO_SUCH_JOB) return [{ answer: { outcome: "not_found" } }];
    if (job === DONE_JOB || job === CANCELED_JOB) return [{ answer: { outcome: "illegal" } }];
    if (percent !== null && (percent < 0 || percent > 100)) {
      return [{ answer: { outcome: "invalid_percent" } }];
    }
    saved.set(job, percent);
    return [
      { answer: { outcome: "changed", business_id: business, job_id: job, job_percent: percent } },
    ];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = percentCallers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const put = (job: string, payload: unknown, token = "boss") =>
    app.request(`/v1/jobs/${job}/percent`, {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  return { put, db, saved };
}

describe("PUT /v1/jobs/{jobId}/percent", () => {
  it("Given an open job with no percent, when the owner sets its percent to 50, then the answer shows jobPercent 50", async () => {
    const { put } = percentSetup();

    const response = await put(JOB, { businessId: BUSINESS, jobPercent: 50 });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      percent: { businessId: BUSINESS, jobId: JOB, jobPercent: 50 },
    });
  });

  it("Given a job at 50%, when the owner sets its percent to null, then the answer shows jobPercent null", async () => {
    const { put, saved } = percentSetup();
    await put(JOB, { businessId: BUSINESS, jobPercent: 50 });

    const response = await put(JOB, { businessId: BUSINESS, jobPercent: null });

    expect(await response.json()).toEqual({
      percent: { businessId: BUSINESS, jobId: JOB, jobPercent: null },
    });
    expect(saved.get(JOB)).toBeNull();
  });

  it("Given a job at 50%, when the owner sends 50 again, then they get 200 with the same answer and no new audit row", async () => {
    const { put } = percentSetup();
    const first = await put(JOB, { businessId: BUSINESS, jobPercent: 50 });

    const again = await put(JOB, { businessId: BUSINESS, jobPercent: 50 });

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
  });

  it("Given an open job, when the owner sets its percent to 0 or to 100, then it is saved", async () => {
    const { put, saved } = percentSetup();

    const zero = await put(JOB, { businessId: BUSINESS, jobPercent: 0 });
    const hundred = await put(OPEN_JOB, { businessId: BUSINESS, jobPercent: 100 });

    expect([zero.status, hundred.status]).toEqual([200, 200]);
    expect([saved.get(JOB), saved.get(OPEN_JOB)]).toEqual([0, 100]);
  });

  it.each([
    ["37.5", 37.5],
    ["101", 101],
    ["-1", -1],
    ['"50"', "50"],
  ])(
    "Given a percent of %s, when sent, then 400 validation_failed and nothing changes",
    async (_name, jobPercent) => {
      const { put, db } = percentSetup();

      const response = await put(JOB, { businessId: BUSINESS, jobPercent });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toEqual([]);
    },
  );

  it("Given a missing jobPercent, when sent, then 400 validation_failed and nothing changes", async () => {
    const { put, db } = percentSetup();

    const response = await put(JOB, { businessId: BUSINESS });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("Given a done job or a canceled job, when the owner sets its percent, then they get 409 illegal_status_change", async () => {
    const { put } = percentSetup();

    const done = await put(DONE_JOB, { businessId: BUSINESS, jobPercent: 10 });
    const canceled = await put(CANCELED_JOB, { businessId: BUSINESS, jobPercent: 10 });

    expect([done.status, canceled.status]).toEqual([409, 409]);
    expect((await errorOf(done)).code).toBe("illegal_status_change");
    expect((await errorOf(canceled)).code).toBe("illegal_status_change");
  });

  it("Given a jobId that does not exist, a removed (soft deleted) job, or a job of another business, when the owner sets its percent, then 404 not_found", async () => {
    const { put } = percentSetup();

    const unknown = await put(NO_SUCH_JOB, { businessId: BUSINESS, jobPercent: 40 });
    const otherBusiness = await put(JOB, { businessId: OTHER_BUSINESS, jobPercent: 40 });

    expect([unknown.status, otherBusiness.status]).toEqual([404, 404]);
    expect((await errorOf(unknown)).code).toBe("not_found");
    expect((await errorOf(otherBusiness)).code).toBe("not_found");
  });

  it("Given a tech of the business, when they set the percent of their own job or any job, then they get 403 permission_denied and nothing changes", async () => {
    const { put, db } = percentSetup();

    const own = await put(JOB, { businessId: BUSINESS, jobPercent: 90 }, "ann");
    const other = await put(OPEN_JOB, { businessId: BUSINESS, jobPercent: 90 }, "ann");

    expect([own.status, other.status]).toEqual([403, 403]);
    expect((await errorOf(own)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given the owner of business A, when they set the percent of a job in business B, then they get 404 not_found and B's job is unchanged", async () => {
    const { put, db } = percentSetup();

    const response = await put(JOB, { businessId: OTHER_BUSINESS, jobPercent: 90 });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("Given a signed-in person with no business, when they call the route, then they get 403 no_business", async () => {
    const { put, db } = percentSetup();

    const response = await put(JOB, { businessId: BUSINESS, jobPercent: 90 }, "cal");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("no_business");
    expect(db.calls).toEqual([]);
  });

  it("Given a removed business and a token issued before the removal (up to one hour old), when its owner sets a job's percent, then 403 permission_denied and nothing changes, same as other routes (derived)", async () => {
    const { put, saved } = percentSetup();

    const response = await put(JOB, { businessId: GONE_BUSINESS, jobPercent: 90 }, "gone");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(saved.size).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-15-1140-offer-area (Saving the place), changed by
// agent-os/specs/2026-12-15-1740-new-job-picked-place (B207): the API looks up `placeId` itself.
const BROOKLYN_PLACE = "fake-412-7th-ave";
const placeOf = (call: { params: readonly unknown[] } | undefined) => {
  const sent = call?.params[2];
  return typeof sent === "string" ? JSON.parse(sent) : sent;
};

/** The maps fake, counting each resolve; `down` makes resolve throw MapsUnavailable. */
function countingMaps(down?: "unavailable" | "not_allowed") {
  const maps = createFakeMapsProvider();
  const resolves: { placeId: string; sessionToken: string }[] = [];
  return {
    ...maps,
    resolves,
    resolve: async (input: { placeId: string; sessionToken: string }) => {
      resolves.push(input);
      if (down) throw new MapsUnavailable(down);
      return maps.resolve(input);
    },
  };
}

const placeSaves = (db: { calls: FakeDbCall[] }) =>
  db.calls.filter((call) => call.text.includes("save_place"));
const savedNoPlace = (db: { calls: FakeDbCall[] }) =>
  placeSaves(db).every((call) => placeOf(call) === null);

describe("POST /v1/jobs with a placeId", () => {
  it("Given an owner, when they create a job with a `placeId` the fake maps knows, then the job's place is saved with that place's city, ZIP, lat and lng", async () => {
    const maps = countingMaps();
    const { post, db, transactionOf } = setup({ maps });

    const response = await post({ ...body, placeId: BROOKLYN_PLACE });

    expect(response.status).toBe(201);
    expect(maps.resolves.map((call) => call.placeId)).toEqual([BROOKLYN_PLACE]);
    const saves = placeSaves(db);
    expect(saves).toHaveLength(1);
    expect(saves[0]?.userId).toBe(OLIVE);
    expect(saves[0]?.params.slice(0, 2)).toEqual([BUSINESS, JOB]);
    expect(placeOf(saves[0])).toEqual({
      city: "Brooklyn",
      postal_code: "11215",
      lat: 40.6635,
      lng: -73.9826,
    });
    // Saved right after the job, in the same transaction.
    const create = transactionOf.find((call) => call.text.includes("create_job"));
    const save = transactionOf.find((call) => call.text.includes("save_place"));
    expect(save?.transaction).toBe(create?.transaction);
    expect(transactionOf.indexOf(save as never)).toBeGreaterThan(
      transactionOf.indexOf(create as never),
    );
  });

  it("Given an owner, when they create a job with no `placeId`, then maps is not asked and no place is saved", async () => {
    const maps = countingMaps();
    const { post, db } = setup({ maps });

    const response = await post(body);

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([]);
    expect(savedNoPlace(db)).toBe(true);
  });

  it("Given a `placeId` maps does not know, when the owner creates a job, then the job is created (201) with no place", async () => {
    const maps = countingMaps();
    const { post, db } = setup({ maps });

    const response = await post({ ...body, placeId: "unknown-place" });

    expect(response.status).toBe(201);
    expect(maps.resolves.map((call) => call.placeId)).toEqual(["unknown-place"]);
    expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(true);
    expect(savedNoPlace(db)).toBe(true);
  });

  it.each(["unavailable", "not_allowed"] as const)(
    "Given maps %s, when the owner creates a job with a `placeId`, then the job is created (201) with no place and the log has the reason only",
    async (reason) => {
      const maps = countingMaps(reason);
      const lines: string[] = [];
      const { post, db } = setup({ maps, lines });

      const response = await post({ ...body, placeId: BROOKLYN_PLACE });

      expect(response.status).toBe(201);
      expect(maps.resolves).toHaveLength(1);
      expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(true);
      expect(savedNoPlace(db)).toBe(true);
      expect(lines.some((line) => line.includes(reason))).toBe(true);
      expect(lines.join("\n")).not.toContain(BROOKLYN_PLACE);
    },
  );

  it.each([
    ["a slash", "places/abc"],
    ["a dot", "abc.def"],
    ["an empty string", ""],
    ["over 300 characters", "a".repeat(301)],
  ])(
    "Given a `placeId` that breaks the rule (%s), when sent, then the answer is 400 at `placeId` and no job is made",
    async (_name, placeId) => {
      const maps = countingMaps();
      const { post, db } = setup({ maps });

      const response = await post({ ...body, placeId });

      expect(response.status).toBe(400);
      const error = await errorOf(response);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((detail) => detail.path)).toEqual(["placeId"]);
      expect(maps.resolves).toEqual([]);
      expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(false);
    },
  );

  it("Given a body with a `place` (lat, lng, city) and no `placeId`, when the owner creates a job, then no place is saved (the API never takes a point from the phone)", async () => {
    const maps = countingMaps();
    const { post, db } = setup({ maps });
    const place = { lat: 40.6635, lng: -73.9826, city: "Brooklyn", postalCode: "11215" };

    const response = await post({ ...body, place });

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([]);
    expect(savedNoPlace(db)).toBe(true);
  });

  it("Given a replay of a job already made (`existing`), when it has a `placeId`, then the place is not saved again", async () => {
    const { post, db } = setup({ maps: countingMaps() });

    const response = await post({ ...body, id: REPLAY, placeId: BROOKLYN_PLACE });

    expect(response.status).toBeLessThan(300);
    expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(true);
    expect(placeSaves(db)).toEqual([]);
  });

  it("Given a caller over the address limit (120 a minute, shared with suggest and resolve), when they create a job with a `placeId`, then maps is not asked and the job is created with no place", async () => {
    const maps = countingMaps();
    const { post, suggest, db } = setup({ maps });
    for (let i = 0; i < 120; i++) await suggest("412 7th");

    const response = await post({ ...body, placeId: BROOKLYN_PLACE });

    expect(response.status).toBe(201);
    expect(maps.resolves).toEqual([]);
    expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(true);
    expect(savedNoPlace(db)).toBe(true);
  });

  it("Given a caller who made 120 creates with a `placeId` in the last minute, when they call suggest, then it is 429 rate_limited (the limit is shared, derived)", async () => {
    const maps = countingMaps();
    const { post, suggest } = setup({ maps });
    for (let i = 0; i < 120; i++) {
      const id = `0193b6a0-7c00-7000-8000-000000001${String(i).padStart(3, "0")}`;
      await post({ ...body, id, placeId: BROOKLYN_PLACE });
    }

    const response = await suggest("412 7th");

    expect(maps.resolves).toHaveLength(120);
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
  });

  it("Given a create with a `placeId`, when it is logged, then the log has no place id, address, lat or lng", async () => {
    const lines: string[] = [];
    const maps = countingMaps();
    const { post } = setup({ maps, lines });

    const response = await post({ ...body, placeId: BROOKLYN_PLACE });

    expect(response.status).toBe(201);
    expect(maps.resolves).toHaveLength(1);
    expect(lines.length).toBeGreaterThan(0);
    const logged = lines.join("\n");
    for (const secret of [BROOKLYN_PLACE, "412 7th Ave", "40.6635", "-73.9826"]) {
      expect(logged).not.toContain(secret);
    }
  });
});

// Spec: agent-os/specs/2026-12-15-1740-new-job-picked-place (B207, Permissions)
describe("POST /v1/jobs with a placeId, permissions", () => {
  it("Given a tech (no `job.create`), when they create a job with a `placeId`, then the answer is 403, maps is not asked and nothing is saved", async () => {
    const maps = countingMaps();
    const { post, db } = setup({ maps });

    const response = await post({ ...body, placeId: BROOKLYN_PLACE }, "ann");

    expect(response.status).toBe(403);
    expect(maps.resolves).toEqual([]);
    expect(db.calls).toEqual([]);
  });

  it("Given a caller not in the business, when they create a job with a `placeId`, then the answer is 404 and maps is not asked", async () => {
    const maps = countingMaps();
    const { post, db } = setup({ maps });

    const response = await post({ ...body, businessId: OTHER_BUSINESS, placeId: BROOKLYN_PLACE });

    expect(response.status).toBe(404);
    expect(maps.resolves).toEqual([]);
    expect(db.calls).toEqual([]);
  });

  it("Given an owner whose `job.create` right was removed after the token was made, when they create a job with a `placeId`, then maps is not asked (live check before the paid call)", async () => {
    const maps = countingMaps();
    const { post, db } = setup({ maps, liveCheckRefused: true });

    await post({ ...body, placeId: BROOKLYN_PLACE });

    expect(maps.resolves).toEqual([]);
    expect(db.calls.filter((call) => call.text.includes("check_job_create"))).toEqual([
      { userId: OLIVE, text: "select jobs.check_job_create($1)", params: [BUSINESS] },
    ]);
    expect(placeSaves(db)).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). Optional customer email at create.
describe("POST /v1/jobs with customerEmail", () => {
  it("Given an owner, when they create a job with customerEmail, then the customer is saved with that email and the answer's customer shows it", async () => {
    const { post, db, transactionOf } = setup();

    const response = await post({ ...body, customerEmail: " Dana@Example.COM " });

    expect(response.status).toBe(201);
    const saves = db.calls.filter((call) => call.text.includes("save_customer_email"));
    expect(saves).toHaveLength(1);
    expect(saves[0]?.userId).toBe(OLIVE);
    expect(saves[0]?.params.slice(0, 3)).toEqual([BUSINESS, JOB, "dana@example.com"]);
    // Saved right after the job, in the same transaction.
    const create = transactionOf.find((call) => call.text.includes("create_job"));
    const save = transactionOf.find((call) => call.text.includes("save_customer_email"));
    expect(save?.transaction).toBe(create?.transaction);
    expect(transactionOf.indexOf(save as never)).toBeGreaterThan(
      transactionOf.indexOf(create as never),
    );
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ id: CARLA, email: "dana@example.com" });
  });

  it('Given a createJob with customerEmail "dana@", when it is sent, then it answers 400 validation_failed at path customerEmail and no job is saved', async () => {
    const { post, db } = setup();

    const response = await post({ ...body, customerEmail: "dana@" });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["customerEmail"]);
    expect(db.calls.some((call) => call.text.includes("create_job"))).toBe(false);
    expect(db.calls.some((call) => call.text.includes("save_customer_email"))).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-19-0530-per-job-length (B143)
describe("POST /v1/jobs with durationMinutes", () => {
  const createCall = (calls: readonly FakeDbCall[]) =>
    calls.find((call) => call.text.includes("create_job"));

  it("given job type Rekey (60 min), when the owner creates a job without `durationMinutes`, then the job is saved and answered with `durationMinutes` 60", async () => {
    const { post, db } = setup();

    const response = await post(body);

    expect(response.status).toBe(201);
    expect(
      ((await response.json()) as { job: { durationMinutes: unknown } }).job.durationMinutes,
    ).toBe(60);
    expect(createCall(db.calls)?.params).toHaveLength(15);
    expect(createCall(db.calls)?.params[13]).toBeNull();
  });

  it("given job type Rekey (60 min), when the owner creates a job with `durationMinutes` 90, then the job is saved and answered with 90", async () => {
    const { post, db } = setup();

    const response = await post({ ...body, durationMinutes: 90 });

    expect(response.status).toBe(201);
    expect(
      ((await response.json()) as { job: { durationMinutes: unknown } }).job.durationMinutes,
    ).toBe(90);
    expect(createCall(db.calls)?.params[13]).toBe(90);
    expect(createCall(db.calls)?.text).toContain("$14");
  });

  it("given `durationMinutes` 4, 1441 or 90.5, when createJob is called, then the answer is 400 `validation_failed` with path `durationMinutes` and nothing is saved", async () => {
    const { post, db } = setup();

    for (const durationMinutes of [4, 1441, 90.5]) {
      const response = await post({ ...body, durationMinutes });
      const error = await errorOf(response);
      expect(response.status).toBe(400);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((detail) => detail.path)).toEqual(["durationMinutes"]);
    }
    expect(createCall(db.calls)).toBeUndefined();
  });

  it("given a caller without `job.create`, when they send createJob with `durationMinutes`, then they get 403 and nothing is saved", async () => {
    const { post, db } = setup();

    const response = await post({ ...body, durationMinutes: 90 }, "ann");

    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids (B184): drafts saved before UUIDv7 hold v4 ids.
describe("POST /v1/jobs with an old v4 id", () => {
  const V4_JOB = "3f2b8c4e-9a1d-4e6f-8b2a-5c7d9e0f1a2b";

  it("Given a createJob body whose id is a v4 uuid (a draft from before), when it is sent, then the job is created with that id", async () => {
    const { post, db } = setup();

    const response = await post({ ...body, id: V4_JOB });

    expect(response.status).toBe(201);
    expect(((await response.json()) as { job: { id: unknown } }).job.id).toBe(V4_JOB);
    expect(db.calls.find((call) => call.text.includes("create_job"))?.params[0]).toBe(V4_JOB);
  });
});
