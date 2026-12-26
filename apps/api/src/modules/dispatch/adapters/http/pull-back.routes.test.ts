// Spec: agent-os/specs/2026-12-18-1600-undo-job-sent (B233, acceptance "API" and "Permissions").
// The route over a fake database that answers like dispatch.pull_back_job(business, job). The
// function itself is in supabase/tests/pull_back_job.sql.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakePushSender } from "../../../../integrations/push";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const IVY = "0193b6a0-7c00-7000-8000-0000000000a5";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const OFFERED_JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TAKEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const ILLEGAL_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const EVENT_ID = "0193b6a0-7c00-7000-8000-0000000000e8";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.assign", "job.view_all", "job.accept"] },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  ivy: { userId: IVY, businesses: { [BUSINESS]: ["job.view_all"] } },
  // Bob is in both: owner of B, tech of A.
  bob: {
    userId: BOB,
    businesses: { [OTHER_BUSINESS]: ["job.assign", "job.view_all"], [BUSINESS]: ["job.accept"] },
  },
};

const newJobRow = (id: string) => ({
  id,
  number: 1042,
  business_id: BUSINESS,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "new",
  tech_id: null,
  address: "1 Main St, Austin",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-18T16:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
});

/** Answers like dispatch.pull_back_job. TAKEN_JOB was Ann's; ILLEGAL_JOB is arrived. */
function pullBackAnswer(params: readonly unknown[]) {
  const [business, job] = params;
  if (business !== BUSINESS || job === MISSING_JOB) return { outcome: "not_found" };
  if (job === ILLEGAL_JOB) return { outcome: "illegal" };
  const told = job === TAKEN_JOB;
  return { outcome: "pulled_back", job: newJobRow(job as string), tech_notified: told };
}

/** The NotificationSaved row the pull-back writes for Ann when it tells her. */
const savedFor = (job: unknown) => ({
  id: EVENT_ID,
  business_id: BUSINESS,
  name: "NotificationSaved",
  occurred_at: "2026-12-18T16:00:04+00:00",
  payload: { notificationId: NOTIFICATION, userId: ANN, jobId: job, category: "job_changed" },
  attempts: 1,
});

function setup() {
  const waiting: unknown[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_events")) return waiting.splice(0);
    if (!text.includes("pull_back_job")) return [];
    const answer = pullBackAnswer(params);
    if (answer.tech_notified) waiting.push(savedFor(params[1]));
    return [{ answer }];
  });
  const push = createFakePushSender();
  const app = createApp({
    logger: createLogger("fatal"),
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
    app.request(`/v1/jobs/${job}/pull-back`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const pullBackCalls = () => db.calls.filter((call) => call.text.includes("pull_back_job"));
  return { post, push, pullBackCalls };
}

const errorOf = async (response: Response) => ((await response.clone().json()) as ApiError).error;
const inBusiness = { businessId: BUSINESS };

interface PullBackBody {
  job: { id: string; status: string; techId: string | null };
  techNotified: boolean;
}

describe("POST /v1/jobs/{jobId}/pull-back", () => {
  it("given an owner and an offered job, when they send pullBackJob, then 200 answers the job new with no tech and techNotified false", async () => {
    const { post, push, pullBackCalls } = setup();

    const response = await post(OFFERED_JOB, inBusiness);

    expect(response.status, await response.clone().text()).toBe(200);
    expect((await response.json()) as PullBackBody).toEqual(
      expect.objectContaining({
        job: expect.objectContaining({ id: OFFERED_JOB, status: "new", techId: null }),
        techNotified: false,
      }),
    );
    expect(pullBackCalls().map((call) => call.params)).toEqual([[BUSINESS, OFFERED_JOB]]);
    expect(push.sent).toEqual([]);
  });

  it("given a job a tech took, when it is pulled back, then 200 with techNotified true and the job_changed push is delivered now", async () => {
    const { post, push } = setup();

    const response = await post(TAKEN_JOB, inBusiness);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(((await response.json()) as PullBackBody).techNotified).toBe(true);
    expect(push.sent).toEqual([
      {
        userId: ANN,
        notificationId: NOTIFICATION,
        businessId: BUSINESS,
        category: "job_changed",
        jobId: TAKEN_JOB,
        text: null,
      },
    ]);
  });

  it("given a businessId that is not a UUID, when sent, then 400 validation_failed", async () => {
    const { post, pullBackCalls } = setup();

    const response = await post(OFFERED_JOB, { businessId: "not-a-uuid" });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(pullBackCalls()).toEqual([]);
  });

  it("given no such job, when sent, then 404 not_found", async () => {
    const { post } = setup();

    const response = await post(MISSING_JOB, inBusiness);

    expect(response.status).toBe(404);
    expect(await errorOf(response)).toMatchObject({ code: "not_found", message: "Not found" });
  });

  it("given an arrived, done or canceled job, when sent, then 409 illegal_status_change", async () => {
    const { post } = setup();

    const response = await post(ILLEGAL_JOB, inBusiness);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });
});

describe("pull-back permissions", () => {
  it.each([
    ["a tech with only job.accept", "ann"],
    ["office staff without job.assign", "ivy"],
  ])("given %s, when they send pullBackJob, then 403", async (_who, token) => {
    const { post, pullBackCalls } = setup();

    const response = await post(OFFERED_JOB, inBusiness, token);

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(pullBackCalls()).toEqual([]);
  });

  it("given a person in businesses A and B, when they pull back a job of A naming B, where they assign, then 404 and the job is unchanged", async () => {
    const { post, push, pullBackCalls } = setup();

    const response = await post(OFFERED_JOB, { businessId: OTHER_BUSINESS }, "bob");

    expect(response.status).toBe(404);
    expect(pullBackCalls().map((call) => call.params[0])).toEqual([OTHER_BUSINESS]);
    expect(push.sent).toEqual([]);
  });
});
