// Edit a job before and after accept (spec 2026-12-15-1030-edit-job).
import { type ApiError, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import {
  createFakeMapsProvider,
  type MapsProvider,
  MapsUnavailable,
} from "../../../../integrations/maps";
import { createFakePushSender } from "../../../../integrations/push";
import { createFakeDb, type FakeDbCall } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const CAL = "0193b6a0-7c00-7000-8000-0000000000a5";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const NEW_JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ACCEPTED_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const DONE_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const CANCELED_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const DELETED_TYPE = "0193b6a0-7c00-7000-8000-0000000000e3";
const UNKNOWN_TYPE = "0193b6a0-7c00-7000-8000-0000000000e9";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const EVENT_ID = "0193b6a0-7c00-7000-8000-0000000000e8";
// B204: Ann's other job, and a time for the accepted job that overlaps it.
const ANNS_OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c7";
const BUSY_TIME = "2099-03-01T16:30:00.000Z";
// B143: a length for the accepted job that reaches into Ann's other job.
const BUSY_LENGTH = 90;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create", "job.view_all"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  cal: { userId: CAL, businesses: { [BUSINESS]: ["job.create"] } },
  // B207: the owner of business B.
  bob: {
    userId: "0193b6a0-7c00-7000-8000-0000000000b0",
    businesses: { [OTHER_BUSINESS]: ["job.create", "job.view_all"] },
  },
};

const jobRowOf = (id: string, changes: Record<string, unknown>) => ({
  id,
  business_id: BUSINESS,
  number: 1001,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: TYPE,
  status: id === ACCEPTED_JOB ? "accepted" : "new",
  tech_id: id === ACCEPTED_JOB ? ANN : null,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: { car_make: "Honda" },
  created_at: "2026-12-15T03:00:00+00:00",
  stuck: false,
  // B143: the job type's length (60) unless the edit sent one.
  duration_minutes: 60,
  ...changes,
});

/** The changes jsonb the API sent (as text, like create_job's custom fields, or as an object). */
const changesOf = (call: FakeDbCall | undefined) => {
  const sent = call?.params[2];
  return typeof sent === "string" ? JSON.parse(sent) : sent;
};

/** Answers like jobs.job_type_for_edit (B112). The deleted type is still found here: it goes between this read and the edit. */
function typeAnswer(type: unknown) {
  if (type !== TYPE && type !== DELETED_TYPE) return { outcome: "not_found" };
  const fields = [{ key: "car_make", label: "Car make", type: "text", required: true }];
  return { outcome: "found", fields };
}

const isPast = (at: unknown) => typeof at === "string" && Date.parse(at) < Date.now() - 5 * 60_000;

/**
 * Answers like jobs.edit_job: c1 is new, c3 accepted by Ann, c5 done, c6 canceled. Moving c3 to
 * BUSY_TIME overlaps Ann's other job unless allow_overlap (4th argument) is true (B204).
 */
function editAnswer(
  job: unknown,
  changes: Record<string, unknown>,
  business: unknown = BUSINESS,
  allowOverlap: unknown = false,
) {
  // Every job here is business A's: business B sees none of them.
  if (business !== BUSINESS) return { outcome: "not_found" };
  if (job === DONE_JOB || job === CANCELED_JOB) return { outcome: "illegal" };
  if (job !== NEW_JOB && job !== ACCEPTED_JOB) return { outcome: "not_found" };
  const windowClashes =
    changes.scheduled_at === BUSY_TIME || changes.duration_minutes === BUSY_LENGTH;
  if (job === ACCEPTED_JOB && windowClashes && allowOverlap !== true) {
    return { outcome: "tech_busy", busy_job_ids: [ANNS_OTHER_JOB] };
  }
  if (changes.job_type_id === DELETED_TYPE) return { outcome: "unknown_job_type" };
  if (isPast(changes.scheduled_at)) return { outcome: "scheduled_in_past" };
  const edited = jobRowOf(String(job), changes);
  return { outcome: "edited", job: edited, tech_notified: job === ACCEPTED_JOB };
}

/** The NotificationSaved row jobs.edit_job writes for Ann when it notifies her. */
const savedFor = (job: unknown) => ({
  id: EVENT_ID,
  business_id: BUSINESS,
  name: "NotificationSaved",
  occurred_at: "2026-12-15T10:30:00+00:00",
  payload: { notificationId: NOTIFICATION, userId: ANN, jobId: job, category: "job_changed" },
  attempts: 1,
});

/** Before a paid lookup: the job is found here, no pick is remembered (B226), and the check (B678). */
function placeChecks(text: string, take: () => string = () => "taken") {
  if (text.includes("job_id_state")) return [{ state: "here" }];
  if (text.includes("picked_place")) return [{ pick: null }];
  if (text.includes("billing.take")) return [{ answer: { outcome: take() } }];
  return undefined;
}

/** A database for the edit route, with the outbox (B76): claim_events hands each row out once. */
function setup(options: { maps?: MapsProvider; take?: () => string } = {}) {
  const waiting: unknown[] = [];
  const db = createFakeDb((text, params) => {
    // B62: jobs.save_place answers {outcome: saved | not_found}.
    if (text.includes("save_place")) return [{ answer: { outcome: "saved" } }];
    if (text.includes("job_type_for_edit")) return [{ answer: typeAnswer(params[2]) }];
    const beforeLookup = placeChecks(text, options.take);
    if (beforeLookup) return beforeLookup;
    if (text.includes("claim_events")) return waiting.splice(0);
    if (!text.includes("edit_job")) return [];
    const answer = editAnswer(
      params[1],
      changesOf({ userId: "", text, params }),
      params[0],
      params[3],
    );
    if ("tech_notified" in answer && answer.tech_notified) waiting.push(savedFor(params[1]));
    return [{ answer }];
  });
  const push = createFakePushSender();
  // Which asCaller transaction each call ran in, so a test can see two calls share one.
  const transactionOf: { text: string; transaction: number }[] = [];
  let transactions = 0;
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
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
    push,
    ...(options.maps ? { maps: options.maps } : {}),
  });
  const patch = (job: string, body: unknown, token = "olive") =>
    app.request(`/v1/jobs/${job}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const editCalls = () => db.calls.filter((call) => call.text.includes("edit_job"));
  const saveCalls = () => db.calls.filter((call) => call.text.includes("save_place"));
  return { patch, db, push, editCalls, saveCalls, transactionOf };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("PATCH /v1/jobs/{jobId}", () => {
  it("given a new job, when PATCH /v1/jobs/{jobId} is sent with a new address, then the answer is 200 with the numbered job and techNotified false", async () => {
    const { patch, editCalls, push } = setup();

    const response = await patch(NEW_JOB, { businessId: BUSINESS, address: "  2 Oak St " });

    expect(response.status).toBe(200);
    const answer = (await response.json()) as {
      job: { id: string; number: number; address: string };
      techNotified: boolean;
    };
    expect(answer).toMatchObject({
      job: { id: NEW_JOB, number: 1001, address: "2 Oak St" },
      techNotified: false,
    });
    expect(editCalls()).toHaveLength(1);
    expect(editCalls()[0]?.userId).toBe(OLIVE);
    expect(editCalls()[0]?.params.slice(0, 2)).toEqual([BUSINESS, NEW_JOB]);
    expect(changesOf(editCalls()[0])).toEqual({ address: "2 Oak St" });
    expect(push.sent).toEqual([]);
  });

  it("given an accepted job, when it is edited, then the answer has techNotified true and the tech's push is sent in the request", async () => {
    const { patch, push } = setup();

    const response = await patch(ACCEPTED_JOB, { businessId: BUSINESS, notes: "Back door" });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { techNotified: boolean }).techNotified).toBe(true);
    expect(push.sent).toEqual([
      {
        userId: ANN,
        notificationId: NOTIFICATION,
        businessId: BUSINESS,
        category: "job_changed",
        jobId: ACCEPTED_JOB,
        text: null,
      },
    ]);
  });

  it("given quoted price, lead source and notes sent as null (or blank notes), when it is sent, then the database is asked to clear them", async () => {
    const { patch, editCalls } = setup();

    const cleared = await patch(NEW_JOB, {
      businessId: BUSINESS,
      quotedPriceCents: null,
      leadSource: null,
      notes: "   ",
    });

    expect(cleared.status).toBe(200);
    expect(changesOf(editCalls()[0])).toEqual({
      quoted_price_cents: null,
      lead_source: null,
      notes: null,
    });
  });

  it("given a body with only businessId, when it is sent, then the answer is 400 validation_failed", async () => {
    const { patch, db } = setup();

    const response = await patch(NEW_JOB, { businessId: BUSINESS });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given a quoted price above MAX_QUOTED_PRICE_CENTS (or past the database integer), when it is sent, then the answer is 400 with path quotedPriceCents and the database is not called", async () => {
    const { patch, db } = setup();

    for (const quotedPriceCents of [MAX_QUOTED_PRICE_CENTS + 1, 2_147_483_648]) {
      const response = await patch(NEW_JOB, { businessId: BUSINESS, quotedPriceCents });
      expect(response.status).toBe(400);
      expect((await errorOf(response)).details?.map((detail) => detail.path)).toEqual([
        "quotedPriceCents",
      ]);
    }
    expect(db.calls).toEqual([]);
  });

  it("given jobTypeId without customFields (or the other way), when it is sent, then the answer is 400 validation_failed", async () => {
    const { patch, db } = setup();

    const onlyType = await patch(NEW_JOB, { businessId: BUSINESS, jobTypeId: TYPE });
    const onlyFields = await patch(NEW_JOB, {
      businessId: BUSINESS,
      customFields: { car_make: "Ford" },
    });

    for (const response of [onlyType, onlyFields]) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(db.calls).toEqual([]);
  });

  it("given a job type and custom fields that fit it, when they are sent, then blank values are left out and both reach the database", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      jobTypeId: TYPE,
      customFields: { car_make: "Ford", plate: " " },
    });

    expect(response.status).toBe(200);
    expect(changesOf(editCalls()[0])).toEqual({
      job_type_id: TYPE,
      custom_fields: { car_make: "Ford" },
    });
  });

  it("given custom fields that break the job type, when they are sent, then the answer is 400 with path customFields.<key>", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      jobTypeId: TYPE,
      customFields: {},
    });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["customFields.car_make"]);
    expect(editCalls()).toEqual([]);
  });

  it("given an unknown job type, when it is sent, then the answer is 400 with path jobTypeId", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      jobTypeId: UNKNOWN_TYPE,
      customFields: {},
    });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.map((detail) => detail.path)).toEqual(["jobTypeId"]);
    expect(editCalls()).toEqual([]);
  });

  it("given a job type deleted after its fields were read, when the database answers unknown_job_type, then the answer is 400 with path jobTypeId", async () => {
    const { patch } = setup();

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      jobTypeId: DELETED_TYPE,
      customFields: { car_make: "Ford" },
    });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.map((detail) => detail.path)).toEqual(["jobTypeId"]);
  });

  it("given a changed scheduledAt more than 5 minutes in the past, when it is sent, then the answer is 400 with path scheduledAt", async () => {
    const { patch } = setup();
    const pastTime = new Date(Date.now() - 10 * 60_000).toISOString();

    const response = await patch(NEW_JOB, { businessId: BUSINESS, scheduledAt: pastTime });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["scheduledAt"]);
  });

  it("given a done or canceled job, when it is edited, then the answer is 409 illegal_status_change", async () => {
    const { patch } = setup();

    const done = await patch(DONE_JOB, { businessId: BUSINESS, notes: "Too late" });
    const canceled = await patch(CANCELED_JOB, { businessId: BUSINESS, notes: "Too late" });

    for (const response of [done, canceled]) {
      expect(response.status).toBe(409);
      expect((await errorOf(response)).code).toBe("illegal_status_change");
    }
  });

  it("given no such job, when it is edited, then the answer is 404 not_found", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(MISSING_JOB, { businessId: BUSINESS, notes: "Nobody" });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    // The database said not_found, not a missing route.
    expect(editCalls().map((call) => call.params[1])).toEqual([MISSING_JOB]);
  });

  it("given a caller without job.create in the business, when they edit, then the answer is 403 and the database is not called", async () => {
    const { patch, db } = setup();

    const response = await patch(ACCEPTED_JOB, { businessId: BUSINESS, notes: "Mine" }, "ann");

    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given a caller with job.create but without job.view_all in the business, when they edit, then the answer is 403 and the database is not called", async () => {
    const { patch, db } = setup();

    const response = await patch(NEW_JOB, { businessId: BUSINESS, notes: "Cal" }, "cal");

    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they edit, then the answer is 404 and the database is not called", async () => {
    const { patch, editCalls } = setup();
    const inOwnBusiness = await patch(NEW_JOB, { businessId: BUSINESS, notes: "Own" });

    const response = await patch(NEW_JOB, { businessId: OTHER_BUSINESS, notes: "Other" });

    expect(inOwnBusiness.status).toBe(200);
    expect(response.status).toBe(404);
    expect(editCalls()).toHaveLength(1);
  });

  // Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185). Create: jobs.routes.test.ts
  it("given an owner, when they edit a job, then the answer's job still carries its number (B155 kept)", async () => {
    const { patch } = setup();

    const response = await patch(NEW_JOB, { businessId: BUSINESS, address: "2 Oak St" });

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { number?: number } };
    expect(answer.job.number).toBe(1001);
  });
});

// Spec: agent-os/specs/2026-12-15-1140-offer-area (Saving the place), changed by
// agent-os/specs/2026-12-15-1740-new-job-picked-place (B207): the API looks up `placeId` itself.
const BRONX_PLACE = "fake-120-7th-ave";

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

describe("PATCH /v1/jobs/{jobId} with a placeId", () => {
  it("Given a job with a place, when the owner edits the address with a `placeId`, then the resolved place replaces the old one", async () => {
    const maps = countingMaps();
    const { patch, saveCalls, transactionOf } = setup({ maps });

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      address: "120 7th Ave, New York, NY 10011, USA",
      placeId: BRONX_PLACE,
    });

    expect(response.status).toBe(200);
    expect(maps.resolves.map((call) => call.placeId)).toEqual([BRONX_PLACE]);
    expect(saveCalls()).toHaveLength(1);
    expect(saveCalls()[0]?.userId).toBe(OLIVE);
    expect(saveCalls()[0]?.params.slice(0, 2)).toEqual([BUSINESS, NEW_JOB]);
    expect(changesOf(saveCalls()[0])).toEqual({
      city: "New York",
      postal_code: "10011",
      lat: 40.7397,
      lng: -73.9971,
    });
    const edit = transactionOf.find((call) => call.text.includes("edit_job"));
    const save = transactionOf.find((call) => call.text.includes("save_place"));
    expect(save?.transaction).toBe(edit?.transaction);
  });

  it.each([
    ["unknown to maps", undefined, "unknown-place"],
    ["with maps unavailable", "unavailable" as const, BRONX_PLACE],
    ["with maps not allowed", "not_allowed" as const, BRONX_PLACE],
  ])(
    "Given a job with a place, when the owner edits the address with a `placeId` maps cannot resolve (%s), then the place is cleared",
    async (_name, down, placeId) => {
      const maps = countingMaps(down);
      const { patch, saveCalls } = setup({ maps });

      const response = await patch(NEW_JOB, { businessId: BUSINESS, address: "2 Oak St", placeId });

      expect(response.status).toBe(200);
      expect(maps.resolves.map((call) => call.placeId)).toEqual([placeId]);
      expect(saveCalls()).toHaveLength(1);
      expect(saveCalls()[0]?.params.slice(0, 2)).toEqual([BUSINESS, NEW_JOB]);
      expect(changesOf(saveCalls()[0]) ?? null).toBeNull();
    },
  );

  it("Given a job with a place, when the owner edits the address with no `placeId`, then the place is cleared and maps is not asked", async () => {
    const maps = countingMaps();
    const { patch, saveCalls } = setup({ maps });

    const response = await patch(NEW_JOB, { businessId: BUSINESS, address: "2 Oak St" });

    expect(response.status).toBe(200);
    expect(maps.resolves).toEqual([]);
    expect(saveCalls()).toHaveLength(1);
    expect(changesOf(saveCalls()[0]) ?? null).toBeNull();
  });

  it("Given a job with a place, when the owner edits the address with an old `place` body and no `placeId`, then the place is cleared (derived: the API never takes a point)", async () => {
    const maps = countingMaps();
    const { patch, saveCalls } = setup({ maps });
    const place = { lat: 40.82, lng: -73.925, city: "Bronx", postalCode: "10451" };

    const response = await patch(NEW_JOB, { businessId: BUSINESS, address: "2 Oak St", place });

    expect(response.status).toBe(200);
    expect(maps.resolves).toEqual([]);
    expect(saveCalls()).toHaveLength(1);
    expect(changesOf(saveCalls()[0]) ?? null).toBeNull();
  });

  it("Given a job with a place, when the owner edits other fields only, then the place stays and maps is not asked", async () => {
    const maps = countingMaps();
    const { patch, saveCalls } = setup({ maps });

    const response = await patch(NEW_JOB, { businessId: BUSINESS, notes: "Back door" });

    expect(response.status).toBe(200);
    expect(maps.resolves).toEqual([]);
    expect(saveCalls()).toEqual([]);
  });

  it("Given an edit with `placeId` and no `address`, when sent, then the answer is 400 at `placeId` and maps is not asked", async () => {
    const maps = countingMaps();
    const { patch, db } = setup({ maps });

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      notes: "x",
      placeId: BRONX_PLACE,
    });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["placeId"]);
    expect(maps.resolves).toEqual([]);
    expect(db.calls).toEqual([]);
  });

  it("Given a `placeId` that breaks the rule, when the owner edits a job, then the answer is 400 at `placeId` and nothing is saved (derived)", async () => {
    const maps = countingMaps();
    const { patch, db } = setup({ maps });

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      address: "2 Oak St",
      placeId: "places/abc",
    });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.map((detail) => detail.path)).toEqual(["placeId"]);
    expect(maps.resolves).toEqual([]);
    expect(db.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-15-1740-new-job-picked-place (B207, Permissions)
describe("PATCH /v1/jobs/{jobId} with a placeId, permissions", () => {
  it("Given a tech (no `job.create`), when they edit a job with a `placeId`, then the answer is 403, maps is not asked and nothing is saved", async () => {
    const maps = countingMaps();
    const { patch, db } = setup({ maps });

    const response = await patch(
      ACCEPTED_JOB,
      { businessId: BUSINESS, address: "2 Oak St", placeId: BRONX_PLACE },
      "ann",
    );

    expect(response.status).toBe(403);
    expect(maps.resolves).toEqual([]);
    expect(db.calls).toEqual([]);
  });

  it("Given business A's job, when business B's owner edits it with a `placeId`, then the answer is not found and no place is saved", async () => {
    const maps = countingMaps();
    const { patch, saveCalls } = setup({ maps });

    const response = await patch(
      NEW_JOB,
      { businessId: OTHER_BUSINESS, address: "2 Oak St", placeId: BRONX_PLACE },
      "bob",
    );

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(saveCalls()).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-19-0245-edit-time-reminder (B204)
  it("given an accepted job and a new scheduledAt that overlaps another job of its tech, when PATCH /v1/jobs/{jobId} is sent without allowOverlap, then the answer is 409 tech_busy with each clashing job in details (path busyJobIds, message = job id)", async () => {
    const { patch, editCalls, push } = setup();

    const response = await patch(ACCEPTED_JOB, { businessId: BUSINESS, scheduledAt: BUSY_TIME });

    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect(error.code).toBe("tech_busy");
    expect(error.details).toEqual([{ path: "busyJobIds", message: ANNS_OTHER_JOB }]);
    expect(editCalls()[0]?.params[3]).toBe(false);
    expect(push.sent).toEqual([]);
  });

  it("given the same edit with allowOverlap: true, when it is sent, then the answer is 200 with the new time and techNotified true", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(ACCEPTED_JOB, {
      businessId: BUSINESS,
      scheduledAt: BUSY_TIME,
      allowOverlap: true,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { id: ACCEPTED_JOB, scheduledAt: BUSY_TIME },
      techNotified: true,
    });
    expect(editCalls()[0]?.params[3]).toBe(true);
    expect(changesOf(editCalls()[0])).toEqual({ scheduled_at: BUSY_TIME });
  });

  it("given a body with only businessId and allowOverlap, when it is sent, then the answer is 400 validation_failed (allowOverlap is not a field to change)", async () => {
    const { patch, db } = setup();

    const response = await patch(ACCEPTED_JOB, { businessId: BUSINESS, allowOverlap: true });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-19-0530-per-job-length (B143)
describe("PATCH /v1/jobs/{jobId} with durationMinutes", () => {
  it("given a job of type Rekey (60 min), when the owner edits only its `durationMinutes` to 120, then the answer is `edited` with `durationMinutes` 120", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(NEW_JOB, { businessId: BUSINESS, durationMinutes: 120 });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { id: NEW_JOB, durationMinutes: 120 },
      techNotified: false,
    });
    expect(changesOf(editCalls()[0])).toEqual({ duration_minutes: 120 });
  });

  it("given an owner, when they edit any field of a job, then the answer's job carries its length (`durationMinutes`)", async () => {
    const { patch } = setup();

    const response = await patch(NEW_JOB, { businessId: BUSINESS, notes: "Gate 42" });

    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { job: { durationMinutes: unknown } }).job.durationMinutes,
    ).toBe(60);
  });

  it("given a job of 120 minutes, when the owner changes its job type without `durationMinutes`, then no length is sent (the database takes the new job type's length)", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      jobTypeId: TYPE,
      customFields: { car_make: "Ford" },
    });

    expect(response.status).toBe(200);
    expect(changesOf(editCalls()[0])).not.toHaveProperty("duration_minutes");
    expect(changesOf(editCalls()[0])).not.toHaveProperty("undefined");
  });

  it("given the same job type change with `durationMinutes` 45, when it runs, then the length is 45", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(NEW_JOB, {
      businessId: BUSINESS,
      jobTypeId: TYPE,
      customFields: { car_make: "Ford" },
      durationMinutes: 45,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ job: { durationMinutes: 45 } });
    expect(changesOf(editCalls()[0])).toEqual({
      job_type_id: TYPE,
      custom_fields: { car_make: "Ford" },
      duration_minutes: 45,
    });
  });

  it("given `durationMinutes` 4, 1441 or 90.5, when editJob is called, then the answer is 400 `validation_failed` with path `durationMinutes` and nothing is saved", async () => {
    const { patch, db } = setup();

    for (const durationMinutes of [4, 1441, 90.5]) {
      const response = await patch(NEW_JOB, { businessId: BUSINESS, durationMinutes });
      const error = await errorOf(response);
      expect(response.status).toBe(400);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((detail) => detail.path)).toEqual(["durationMinutes"]);
    }
    expect(db.calls).toEqual([]);
  });

  it("given a body with only `businessId` and `allowOverlap`, when editJob is called, then it is still 400 (length is a field, `allowOverlap` is not)", async () => {
    const { patch, db } = setup();

    const onlyOverlap = await patch(ACCEPTED_JOB, { businessId: BUSINESS, allowOverlap: true });
    const withLength = await patch(ACCEPTED_JOB, {
      businessId: BUSINESS,
      allowOverlap: true,
      durationMinutes: 120,
    });

    expect(onlyOverlap.status).toBe(400);
    expect((await errorOf(onlyOverlap)).code).toBe("validation_failed");
    expect(withLength.status).toBe(200);
    expect(db.calls.filter((call) => call.text.includes("edit_job"))).toHaveLength(1);
  });

  it("given Mike holds accepted jobs X at 16:00 (60 min) and Y at 17:00, when the owner edits X's `durationMinutes` to 90 without `allowOverlap`, then the answer is 409 `tech_busy` with Y in `busyJobIds` and X keeps 60", async () => {
    const { patch, editCalls, push } = setup();

    const response = await patch(ACCEPTED_JOB, {
      businessId: BUSINESS,
      durationMinutes: BUSY_LENGTH,
    });

    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect(error.code).toBe("tech_busy");
    expect(error.details).toEqual([{ path: "busyJobIds", message: ANNS_OTHER_JOB }]);
    expect(changesOf(editCalls()[0])).toEqual({ duration_minutes: BUSY_LENGTH });
    expect(editCalls()[0]?.params[3]).toBe(false);
    expect(push.sent).toEqual([]);
  });

  it("given the same edit with `allowOverlap` true, when it runs, then X is 90 minutes, the answer is `edited`, and Mike gets one `job_changed` notification", async () => {
    const { patch, editCalls, push } = setup();

    const response = await patch(ACCEPTED_JOB, {
      businessId: BUSINESS,
      durationMinutes: BUSY_LENGTH,
      allowOverlap: true,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { id: ACCEPTED_JOB, durationMinutes: BUSY_LENGTH },
      techNotified: true,
    });
    expect(editCalls()[0]?.params[3]).toBe(true);
    expect(push.sent.map((sent) => sent.category)).toEqual(["job_changed"]);
  });

  it("given a caller without `job.create`, when they send editJob with `durationMinutes`, then they get 403 and nothing is saved", async () => {
    const { patch, db } = setup();

    const response = await patch(
      ACCEPTED_JOB,
      { businessId: BUSINESS, durationMinutes: 120 },
      "ann",
    );

    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given an owner of business A, when they edit the length of a job of business B, then they get 404 and the job keeps its length", async () => {
    const { patch, editCalls } = setup();

    const response = await patch(
      NEW_JOB,
      { businessId: OTHER_BUSINESS, durationMinutes: 120 },
      "bob",
    );

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(changesOf(editCalls()[0])).toEqual({ duration_minutes: 120 });
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (A job never stops)
describe("an edit when address search is off (B678)", () => {
  const outcomes: [string, () => string][] = [
    ["no address searches left", () => "limit_reached"],
    ["a business with no address search", () => "not_in_plan"],
    [
      "a check that fails",
      () => {
        throw new Error("connection lost");
      },
    ],
  ];

  it.each(outcomes)(
    "Given %s, when a job is edited with a picked place, then it saves with the address as typed",
    async (_name, take) => {
      const maps = countingMaps();
      const { patch, editCalls, saveCalls } = setup({ maps, take });

      const response = await patch(NEW_JOB, {
        businessId: BUSINESS,
        address: "2 Oak St",
        placeId: BRONX_PLACE,
      });

      expect(response.status).toBe(200);
      expect(changesOf(editCalls()[0])).toMatchObject({ address: "2 Oak St" });
      expect(maps.resolves).toEqual([]);
      expect(JSON.stringify(saveCalls())).not.toContain("40.");
    },
  );
});
