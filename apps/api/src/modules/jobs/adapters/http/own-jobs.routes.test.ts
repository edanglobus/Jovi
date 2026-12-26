// B435: a tech adds a job, and undoes it, through the routes with a fake database. The rules that
// live in SQL are in supabase/tests/{add_own_job,undo_own_job}.sql and own-jobs.routes.db.test.ts.
// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
import type { ApiError, OwnJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import {
  createFakeMapsProvider,
  type MapsProvider,
  MapsUnavailable,
} from "../../../../integrations/maps";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OPEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c0";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
const PICKED = "fake-412-7th-ave";

const TECH_ACTIONS = ["job.accept", "job.update_status", "job.close", "job.add_own"] as const;
const callers: Record<string, Caller> = {
  ann: { userId: ANN, businesses: { [BUSINESS]: [...TECH_ACTIONS] } },
  // A tech whose role never got job.add_own.
  dan: { userId: OLIVE, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
};

/** As jobs.job_answer gives it to this tech: the customer id is all zeros. */
const savedJob = {
  id: JOB,
  number: 1001,
  business_id: BUSINESS,
  customer_id: "00000000-0000-0000-0000-000000000000",
  job_type_id: TYPE,
  status: "accepted",
  tech_id: ANN,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: { car_make: "Honda" },
  created_at: "2026-12-23T10:00:00+00:00",
  stuck: false,
  duration_minutes: 30,
};

interface Options {
  /** What jobs.add_own_job answers. */
  added?: Record<string, unknown>;
  /** What jobs.undo_own_job answers. */
  undone?: Record<string, unknown>;
  /** The database refuses the live right check. */
  refused?: boolean;
  maps?: MapsProvider;
  /** What billing.take answers (B678). Not set: taken. */
  take?: () => string;
  /** The pick this person already read (B226). */
  pick?: Record<string, unknown>;
}

function setup(options: Options = {}) {
  const maps = options.maps ?? createFakeMapsProvider();
  const answers: [name: string, rows: unknown[]][] = [
    ["job_id_state", [{ state: "free" }]],
    ["picked_place", [{ pick: options.pick ?? null }]],
    ["check_job_create", [{ check_job_create: null }]],
    ["add_own_job", [{ answer: options.added ?? { outcome: "created", job: savedJob } }]],
    ["undo_own_job", [{ answer: options.undone ?? { outcome: "undone" } }]],
  ];
  const db = createFakeDb((text, params) => {
    if (options.refused && /add_own_job|undo_own_job/.test(text)) throw dbRefused();
    if (text.includes("billing.take")) {
      return [{ answer: { outcome: options.take?.() ?? "taken" } }];
    }
    if (text.includes("job_type_for_job")) {
      if (params[1] !== TYPE) return [{ answer: { outcome: "not_found" } }];
      const fields = [{ key: "car_make", label: "Car make", type: "text", required: true }];
      return [{ answer: { outcome: "found", fields } }];
    }
    return answers.find(([name]) => text.includes(name))?.[1] ?? [];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    maps,
    db,
  });
  const post = (path: string, payload: unknown, token = "ann") =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  const add = (more: Record<string, unknown> = {}, token?: string) =>
    post("/v1/own-jobs", { ...body, ...more }, token);
  const undo = (businessId = BUSINESS, token?: string) =>
    post(`/v1/own-jobs/${JOB}/undo`, { businessId }, token);
  const callsTo = (name: string) => db.calls.filter((call) => call.text.includes(name));
  return { add, undo, callsTo, maps };
}

const body = {
  id: JOB,
  businessId: BUSINESS,
  phone: "(555) 123-4567",
  customerName: "Carla",
  customerEmail: " Carla@Example.com ",
  address: "1 Main St",
  jobTypeId: TYPE,
  customFields: { car_make: "Honda" },
};

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

/** A refused answer that really comes from this route, not "no such route". */
async function refused(response: Response, status: number, code: string) {
  expect(response.status, await response.clone().text()).toBe(status);
  const error = await errorOf(response);
  expect(error.code).toBe(code);
  return error;
}

describe("POST /v1/own-jobs", () => {
  it("Given a tech, when they add a job, then they get 201 with the accepted job and no answer has a customer id or customer", async () => {
    const { add } = setup({
      // Even if the database told more, it must not go out.
      added: {
        outcome: "created",
        job: { ...savedJob, customer_id: CARLA },
        customer: { id: CARLA, name: "Saved Name" },
      },
    });

    const response = await add();

    expect(response.status, await response.clone().text()).toBe(201);
    const text = await response.clone().text();
    const answer = (await response.json()) as { job: OwnJob };
    expect(Object.keys(answer)).toEqual(["job"]);
    expect(answer.job).toMatchObject({ id: JOB, status: "accepted", techId: ANN });
    expect(answer.job).not.toHaveProperty("customerId");
    expect(text).not.toContain(CARLA);
    expect(text).not.toContain("Saved Name");
  });

  it("Given what was typed, when the job is saved, then one database call holds it all: the phone as E.164, the email lower case, and it runs as the caller", async () => {
    const { add, callsTo } = setup();

    await add({ notes: "Gate 42" });

    const calls = callsTo("add_own_job");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.userId).toBe(ANN);
    expect(calls[0]?.params).toEqual(
      expect.arrayContaining([
        JOB,
        BUSINESS,
        "+15551234567",
        "Carla",
        "carla@example.com",
        "1 Main St",
        TYPE,
        "Gate 42",
      ]),
    );
  });

  it("Given `leadSource`, `urgent` or `durationMinutes` is sent, then it is not used", async () => {
    const { add, callsTo } = setup();

    const response = await add({ leadSource: "yelp", urgent: true, durationMinutes: 777 });

    expect(response.status, await response.clone().text()).toBe(201);
    const params = callsTo("add_own_job")[0]?.params;
    expect(params).not.toContain("yelp");
    expect(params).not.toContain(777);
    expect(params).not.toContain(true);
  });

  it("Given a wrong custom field, then 400 `validation_failed` with createJob's path, and nothing is saved", async () => {
    const { add, callsTo } = setup();

    const error = await refused(await add({ customFields: {} }), 400, "validation_failed");

    expect(error.details?.map((d) => d.path)).toEqual(["customFields.car_make"]);
    expect(callsTo("add_own_job")).toEqual([]);
  });

  it("Given a job type of another business, then 400 `validation_failed` at jobTypeId, and nothing is saved", async () => {
    const { add, callsTo } = setup();

    const error = await refused(await add({ jobTypeId: OPEN_JOB }), 400, "validation_failed");

    expect(error.details?.map((d) => d.path)).toEqual(["jobTypeId"]);
    expect(callsTo("add_own_job")).toEqual([]);
  });

  it("Given a job type deleted between the two calls, then 400 `validation_failed` at jobTypeId", async () => {
    const { add } = setup({ added: { outcome: "unknown_job_type" } });

    const error = await refused(await add(), 400, "validation_failed");

    expect(error.details?.map((d) => d.path)).toEqual(["jobTypeId"]);
  });

  it("Given a start more than 5 minutes ago, then 400 `validation_failed` at scheduledAt", async () => {
    const { add } = setup({ added: { outcome: "scheduled_in_past" } });

    const error = await refused(await add(), 400, "validation_failed");

    expect(error.details?.map((d) => d.path)).toEqual(["scheduledAt"]);
  });

  it("Given this tech holds an open job for that phone, then 409 `open_job_exists` names that job", async () => {
    const { add } = setup({ added: { outcome: "open_job_exists", open_job_ids: [OPEN_JOB] } });

    const error = await refused(await add(), 409, "open_job_exists");

    expect(error.details).toEqual([{ path: "openJobIds", message: OPEN_JOB }]);
  });

  it("Given the id of a job of someone else, then 409 `job_id_taken` and nothing says who has it", async () => {
    const { add } = setup({ added: { outcome: "id_taken" } });

    const error = await refused(await add(), 409, "job_id_taken");

    expect(error.details ?? []).toEqual([]);
  });

  it("Given the same id is sent again, then the saved job is answered as the first time", async () => {
    const first = await setup().add();
    const again = await setup({ added: { outcome: "existing", job: savedJob } }).add();

    expect([first.status, again.status]).toEqual([201, 201]);
    expect(await again.json()).toEqual(await first.json());
  });

  it("Given a picked suggestion, then the job has its place, with at most one paid lookup", async () => {
    const maps = createFakeMapsProvider();
    const resolved: string[] = [];
    const { add, callsTo } = setup({
      maps: {
        ...maps,
        resolve: async (input) => {
          resolved.push(input.placeId);
          return maps.resolve(input);
        },
      },
    });

    const response = await add({ placeId: PICKED });

    expect(response.status, await response.clone().text()).toBe(201);
    expect(resolved).toEqual([PICKED]);
    expect(JSON.stringify(callsTo("add_own_job")[0]?.params)).toContain("Brooklyn");
  });

  it("given the lookup fails, then the job saves with no place", async () => {
    const maps = createFakeMapsProvider();
    const { add, callsTo } = setup({
      maps: {
        ...maps,
        resolve: async () => {
          throw new MapsUnavailable("unavailable");
        },
      },
    });

    const response = await add({ placeId: PICKED });

    expect(response.status, await response.clone().text()).toBe(201);
    expect(JSON.stringify(callsTo("add_own_job")[0]?.params)).not.toContain("Brooklyn");
  });

  it("Given a person without `job.add_own`, when they add, then 403; a person not in the business gets 404; neither reaches the database", async () => {
    const { add, callsTo } = setup();

    await refused(await add({}, "dan"), 403, "permission_denied");
    const error = await refused(await add({ businessId: OTHER_BUSINESS }), 404, "not_found");

    expect(error.message).toBe("Not found");
    expect(callsTo("")).toEqual([]);
  });

  it("Given a tech B turned off with an old token, when they add, then 403", async () => {
    const { add } = setup({ refused: true });

    await refused(await add(), 403, "permission_denied");
  });
});

describe("POST /v1/own-jobs/{jobId}/undo", () => {
  it("Given Undo, then 200 with the job id only, asked as the caller", async () => {
    const { undo, callsTo } = setup();

    const response = await undo();

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ jobId: JOB });
    expect(callsTo("undo_own_job").map((call) => [call.userId, call.params])).toEqual([
      [ANN, [BUSINESS, JOB]],
    ]);
  });

  it("Given it is too late, then 409 `undo_too_late`", async () => {
    const { undo } = setup({ undone: { outcome: "too_late" } });

    await refused(await undo(), 409, "undo_too_late");
  });

  it("Given a job they did not add, then 404", async () => {
    const { undo } = setup({ undone: { outcome: "not_found" } });

    const error = await refused(await undo(), 404, "not_found");

    expect(error.message).toBe("Not found");
  });

  it("Given a person without `job.add_own`, when they undo, then 403; not in the business, 404; a tech turned off with an old token, 403", async () => {
    const { undo } = setup();
    const off = setup({ refused: true });

    await refused(await undo(BUSINESS, "dan"), 403, "permission_denied");
    const error = await refused(await undo(OTHER_BUSINESS), 404, "not_found");
    await refused(await off.undo(), 403, "permission_denied");

    expect(error.message).toBe("Not found");
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (A job never stops)
describe("a job when address search is off (B678)", () => {
  /** The fake maps, keeping each paid lookup. */
  function countingMaps() {
    const maps = createFakeMapsProvider();
    const resolved: string[] = [];
    const resolve: MapsProvider["resolve"] = async (input) => {
      resolved.push(input.placeId);
      return maps.resolve(input);
    };
    return { ...maps, resolve, resolved };
  }
  const fails = () => {
    throw new Error("connection lost");
  };

  it.each([
    ["no address searches left", () => "limit_reached"],
    ["address search paused", () => "paused"],
    ["a business with no address search", () => "not_in_plan"],
    ["a check that fails", fails],
  ])(
    "Given %s, when a job is saved with a picked place, then it saves with the address as typed",
    async (_name, take) => {
      const maps = countingMaps();
      const { add, callsTo } = setup({ maps, take });

      const response = await add({ placeId: PICKED });

      expect(response.status, await response.clone().text()).toBe(201);
      expect(maps.resolved).toEqual([]);
      const saved = callsTo("add_own_job")[0]?.params;
      expect(saved).toContain("1 Main St");
      expect(JSON.stringify(saved)).not.toContain("Brooklyn");
    },
  );

  it("Given a pick this person already read, when the job is saved, then its place is kept and the check is not asked", async () => {
    const pick = { lat: 40.6635, lng: -73.9826, city: "Brooklyn", postal_code: "11215" };
    const read = setup({ maps: countingMaps(), pick });
    const notRead = setup({ maps: countingMaps() });

    await read.add({ placeId: PICKED });
    await notRead.add({ placeId: PICKED });

    expect(JSON.stringify(read.callsTo("add_own_job")[0]?.params)).toContain("Brooklyn");
    expect(read.callsTo("billing.take")).toEqual([]);
    expect(notRead.callsTo("billing.take").map((call) => [call.userId, call.params[0]])).toEqual([
      [ANN, BUSINESS],
    ]);
  });
});
