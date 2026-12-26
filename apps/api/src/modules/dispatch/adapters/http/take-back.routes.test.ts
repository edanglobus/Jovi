// Spec: agent-os/specs/2026-12-15-1947-take-back-job (B109, acceptance "API" and "Permissions"),
// agent-os/specs/2026-12-18-1800-take-back-any-status (B234, acceptance "API").
// The route over a fake database that answers like dispatch.take_back_job(business, job, tech,
// allow_overlap). The function itself is in supabase/tests/take_back_job.sql.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakePushSender, type PushSender } from "../../../../integrations/push";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger, type LogFields, type Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a4";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a5";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BEA = "0193b6a0-7c00-7000-8000-0000000000b1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const MIKES_OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const ILLEGAL_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const EVENT_ID = "0193b6a0-7c00-7000-8000-0000000000e8";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.assign", "job.view_all", "job.accept"] },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.assign", "job.view_all"] } },
};

const jobRow = (status: string, techId: string | null) => ({
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status,
  tech_id: techId,
  address: "1 Main St, Austin",
  scheduled_at: "2026-12-16T15:00:00+00:00",
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-15T19:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
});

/**
 * Answers like dispatch.take_back_job. JOB is Ann's, accepted; Mike is busy unless the owner
 * allows overlap; Eve and Bea can't accept in Key Pro; ILLEGAL_JOB is done; ARRIVED_JOB is Ann's,
 * arrived (B234); Bob's business has none of these jobs. A new tech other than the caller is told.
 */
function takeBackAnswer(params: readonly unknown[]) {
  const [business, job, tech, allowOverlap] = params;
  if (business !== BUSINESS || job === MISSING_JOB) return { outcome: "not_found" };
  if (job === ILLEGAL_JOB) return { outcome: "illegal" };
  if (tech === EVE || tech === BEA) return { outcome: "bad_tech" };
  if (tech === MIKE && allowOverlap !== true) {
    return { outcome: "tech_busy", busy_job_ids: [MIKES_OTHER_JOB] };
  }
  if (tech === ANN) {
    return {
      outcome: "unchanged",
      job: jobRow("accepted", ANN),
      tech_notified: false,
      new_tech_notified: false,
    };
  }
  const moved = tech ? jobRow("accepted", tech as string) : jobRow("new", null);
  const newTechNotified = typeof tech === "string" && tech !== OLIVE;
  return {
    outcome: "taken_back",
    job: moved,
    tech_notified: true,
    new_tech_notified: newTechNotified,
  };
}

/** The NotificationSaved row the take-back writes for Ann when it tells her. */
const savedFor = (job: unknown) => ({
  id: EVENT_ID,
  business_id: BUSINESS,
  name: "NotificationSaved",
  occurred_at: "2026-12-15T19:50:00+00:00",
  payload: { notificationId: NOTIFICATION, userId: ANN, jobId: job, category: "job_changed" },
  attempts: 1,
});

/** A database for the take-back route, with the outbox (B76): claim_events hands each row out once. */
function setup({ push = createFakePushSender() as PushSender } = {}) {
  const waiting: unknown[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_events")) return waiting.splice(0);
    if (!text.includes("take_back_job")) return [];
    const answer = takeBackAnswer(params);
    if (answer.tech_notified) waiting.push(savedFor(params[1]));
    return [{ answer }];
  });
  const errors: { message: string; fields: LogFields | undefined }[] = [];
  const quiet = createLogger("fatal");
  const logger: Logger = {
    ...quiet,
    error: (message, fields) => errors.push({ message, fields }),
    child: () => logger,
  };
  const app = createApp({
    logger,
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
    push,
  });
  const post = (job: string, body: unknown, token = "olive") =>
    app.request(`/v1/jobs/${job}/take-back`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const takeBackCalls = () => db.calls.filter((call) => call.text.includes("take_back_job"));
  return { post, push, errors, takeBackCalls };
}

const errorOf = async (response: Response) => ((await response.clone().json()) as ApiError).error;
const inBusiness = { businessId: BUSINESS };

interface TakeBackBody {
  job: { id: string; status: string; techId: string | null };
  techNotified: boolean;
  newTechNotified: boolean;
}

describe("POST /v1/jobs/{jobId}/take-back", () => {
  it("given an accepted job, when `POST /v1/jobs/{jobId}/take-back` is sent with no `techId`, then the answer is 200 with the `new` job and `techNotified` true, and the old tech got one push with the job id and category `job_changed`", async () => {
    const { post, push } = setup();
    const sender = push as ReturnType<typeof createFakePushSender>;

    const response = await post(JOB, inBusiness);

    expect(response.status, await response.clone().text()).toBe(200);
    expect((await response.json()) as TakeBackBody).toMatchObject({
      job: { id: JOB, status: "new", techId: null },
      techNotified: true,
    });
    expect(sender.sent).toEqual([
      {
        userId: ANN,
        notificationId: NOTIFICATION,
        businessId: BUSINESS,
        category: "job_changed",
        jobId: JOB,
        text: null,
      },
    ]);
  });

  it("given an accepted job, when it is sent with another tech's `techId`, then the answer is 200 with the job `accepted` by that tech", async () => {
    const { post, takeBackCalls } = setup();

    const response = await post(JOB, { ...inBusiness, techId: DAN });

    expect(response.status, await response.clone().text()).toBe(200);
    expect((await response.json()) as TakeBackBody).toMatchObject({
      job: { id: JOB, status: "accepted", techId: DAN },
    });
    expect(takeBackCalls().map((call) => call.params)).toEqual([[BUSINESS, JOB, DAN, false]]);
  });

  it("given the push adapter fails, when the owner takes a job back, then it still answers 200 and the failure is logged", async () => {
    const failing: PushSender = {
      send: async () => {
        throw new Error("push down");
      },
    };
    const { post, errors } = setup({ push: failing });

    const response = await post(JOB, inBusiness);

    expect(response.status, await response.clone().text()).toBe(200);
    const logged = errors.filter(
      (e) => e.message === "push failed" && e.fields?.notificationId === NOTIFICATION,
    );
    expect(logged).toHaveLength(1);
  });

  it("given a `techId` that is not an active member who can accept, when it is sent, then the answer is 400 `validation_failed` with path `techId`", async () => {
    const { post, push } = setup();

    const response = await post(JOB, { ...inBusiness, techId: EVE });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((d) => d.path)).toEqual(["techId"]);
    expect((push as ReturnType<typeof createFakePushSender>).sent).toEqual([]);
  });

  it("given an overlapping new tech and no `allowOverlap`, when it is sent, then the answer is 409 `tech_busy` with `busyJobIds`", async () => {
    const { post, takeBackCalls } = setup();

    const response = await post(JOB, { ...inBusiness, techId: MIKE });

    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect(error.code).toBe("tech_busy");
    expect(error.details).toEqual([{ path: "busyJobIds", message: MIKES_OTHER_JOB }]);
    expect(takeBackCalls().map((call) => call.params)).toEqual([[BUSINESS, JOB, MIKE, false]]);
  });

  it("given an offered, done or canceled job, when it is sent, then the answer is 409 `illegal_status_change`; given no such job, 404 `not_found`", async () => {
    const { post } = setup();

    const illegal = await post(ILLEGAL_JOB, inBusiness);
    const missing = await post(MISSING_JOB, inBusiness);

    expect([illegal.status, missing.status]).toEqual([409, 404]);
    expect((await errorOf(illegal)).code).toBe("illegal_status_change");
    expect(await errorOf(missing)).toMatchObject({ code: "not_found", message: "Not found" });
  });
});

describe("POST /v1/jobs/{jobId}/take-back at any open status (B234)", () => {
  it("given an arrived job, when `POST /v1/jobs/{jobId}/take-back` is sent with no `techId`, then the answer is 200 with the `new` job, `techNotified` true and `newTechNotified` false", async () => {
    const { post, takeBackCalls } = setup();

    const response = await post(ARRIVED_JOB, inBusiness);

    expect(response.status).toBe(200);
    const body = (await response.json()) as TakeBackBody;
    expect(body).toMatchObject({
      job: { status: "new", techId: null },
      techNotified: true,
      newTechNotified: false,
    });
    expect(takeBackCalls().map((call) => call.params)).toEqual([
      [BUSINESS, ARRIVED_JOB, null, false],
    ]);
  });

  it("given a reassign, when the database says both techs were told, then the answer is 200 with `techNotified` and `newTechNotified` true", async () => {
    const { post } = setup();

    const response = await post(ARRIVED_JOB, { ...inBusiness, techId: DAN });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { status: "accepted", techId: DAN },
      techNotified: true,
      newTechNotified: true,
    });
  });
});

describe("take-back permissions", () => {
  it("given the tech who holds the job, when they take it back, then it is refused with 403 `permission_denied` and the job is unchanged", async () => {
    const { post, takeBackCalls } = setup();

    const response = await post(JOB, inBusiness, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(takeBackCalls()).toEqual([]);
  });

  it("given the owner of business B, when they take back a taken job of business A, then the answer is not found and A's job and tech get nothing", async () => {
    const { post, push, takeBackCalls } = setup();

    const asB = await post(JOB, { businessId: OTHER_BUSINESS }, "bob");
    const asA = await post(JOB, inBusiness, "bob");

    expect([asB.status, asA.status]).toEqual([404, 404]);
    // "Not found" from the database or the member check, never "No such route".
    expect(await errorOf(asB)).toMatchObject({ code: "not_found", message: "Not found" });
    expect(await errorOf(asA)).toMatchObject({ code: "not_found", message: "Not found" });
    expect(takeBackCalls().map((call) => call.params[0])).toEqual([OTHER_BUSINESS]);
    expect((push as ReturnType<typeof createFakePushSender>).sent).toEqual([]);
  });

  it("given the owner of business A, when they reassign to a tech of business B only, then the answer is a bad tech (400)", async () => {
    const { post } = setup();

    const response = await post(JOB, { ...inBusiness, techId: BEA });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((d) => d.path)).toEqual(["techId"]);
  });
});
