import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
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
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
const BUSY_PHONE = "+15550009999";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create", "customer.view"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

const savedCustomer = (phone: unknown) => ({
  id: CARLA,
  business_id: BUSINESS,
  phone,
  name: "Carla",
  last_address: "1 Main St",
  job_count: 1,
});

/** A database that answers like jobs.job_type_for_job and jobs.create_job. */
function setup() {
  const db = createFakeDb((text, params) => {
    if (text.includes("job_type_for_job")) {
      if (params[1] !== TYPE) return [{ answer: { outcome: "not_found" } }];
      const fields = [{ key: "car_make", label: "Car make", type: "text", required: true }];
      return [{ answer: { outcome: "found", fields } }];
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
      lead_source: null,
      notes: null,
      custom_fields: JSON.parse(String(params[11])),
      created_at: "2026-12-13T22:30:00+00:00",
      stuck: false,
    };
    return [{ answer: { outcome: "created", job, customer: savedCustomer(params[2]) } }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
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
  return { post, db };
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
          lead_source: null,
          notes: null,
          custom_fields: {},
          created_at: "2026-12-13T22:30:00+00:00",
          stuck: false,
        },
        customer: {
          id: CARLA,
          business_id: BUSINESS,
          phone: "+15551234567",
          name: "Carla",
          last_address: "1 Main St",
          job_count: 1,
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
      status: "offered",
      urgent: false,
      scheduled_at: null,
      job_type: { name: "Car lockout", icon: "car" },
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
