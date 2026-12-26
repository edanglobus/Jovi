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
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TAKEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const DONE_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const EVENT_ID = "0193b6a0-7c00-7000-8000-0000000000e8";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all", "job.cancel"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  canceler: { userId: ANN, businesses: { [BUSINESS]: ["job.cancel"] } },
};

const canceledJob = {
  id: JOB,
  business_id: BUSINESS,
  number: 1042,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "canceled",
  tech_id: null,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-14T03:00:00+00:00",
  stuck: false,
  duration_minutes: 60,
};

/** Answers like jobs.cancel_job: c1 is new, c3 is taken by Ann, c5 is done, anything else is missing. */
function cancelAnswer(params: readonly unknown[]) {
  const [, job] = params;
  if (job === JOB) {
    return { outcome: "canceled", job: canceledJob, tech_notified: false, offers_notified: 0 };
  }
  if (job === TAKEN_JOB) {
    return {
      outcome: "canceled",
      job: { ...canceledJob, id: TAKEN_JOB, tech_id: ANN },
      tech_notified: true,
      offers_notified: 0,
    };
  }
  if (job === DONE_JOB) return { outcome: "illegal" };
  return { outcome: "not_found" };
}

/** The NotificationSaved row jobs.cancel_job writes for Ann when it notifies her. */
const savedFor = (job: unknown) => ({
  id: EVENT_ID,
  business_id: BUSINESS,
  name: "NotificationSaved",
  occurred_at: "2026-12-15T17:00:00+00:00",
  payload: { notificationId: NOTIFICATION, userId: ANN, jobId: job, category: "job_changed" },
  attempts: 1,
});

/** A database for the cancel route, with the outbox (B76): claim_events hands each row out once. */
function setup() {
  const waiting: unknown[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_events")) return waiting.splice(0);
    if (!text.includes("cancel_job")) return [];
    const answer = cancelAnswer(params);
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
    app.request(`/v1/jobs/${job}/cancel`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const cancelCalls = () => db.calls.filter((call) => call.text.includes("cancel_job"));
  return { post, db, push, cancelCalls };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const cancel = (reason = "  Customer found keys ") => ({ businessId: BUSINESS, reason });

describe("POST /v1/jobs/{jobId}/cancel", () => {
  it("given a new or offered job, when the owner cancels it with a reason, then they get 200 with the canceled job and the database gets the trimmed reason", async () => {
    const { post, db } = setup();

    const response = await post(JOB, cancel());

    expect(response.status).toBe(200);
    const body = (await response.json()) as { job: { id: string; status: string } };
    expect([body.job.id, body.job.status]).toEqual([JOB, "canceled"]);
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select jobs.cancel_job($1, $2, $3) as answer",
        params: [BUSINESS, JOB, "Customer found keys"],
      },
    ]);
  });

  it("given a blank reason or one over 300 characters, when it is sent, then the answer is 400 validation_failed and the database is not called", async () => {
    const { post, db } = setup();
    for (const reason of ["   ", "x".repeat(301)]) {
      const response = await post(JOB, cancel(reason));
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(db.calls).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-15-1700-cancel-taken-job (B108)
  it("given an accepted job, when `POST /v1/jobs/{jobId}/cancel` is sent with a reason, then the answer is 200 with the canceled job and `techNotified` true, and the tech got one push with the job id and category `job_changed`", async () => {
    const { post, push } = setup();

    const response = await post(TAKEN_JOB, cancel());

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      job: { id: string; status: string; techId: string | null };
      techNotified: boolean;
    };
    expect(body).toMatchObject({
      job: { id: TAKEN_JOB, status: "canceled", techId: ANN },
      techNotified: true,
    });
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

  it("given a new or offered job, when it is canceled, then the answer is 200 with `techNotified` false", async () => {
    const { post, push } = setup();

    const response = await post(JOB, cancel());

    expect(response.status).toBe(200);
    expect(((await response.json()) as { techNotified?: boolean }).techNotified).toBe(false);
    expect(push.sent).toEqual([]);
  });

  it("given a blank reason or one over 300 characters on a taken job, when it is sent, then the answer is 400 `validation_failed` and the job is unchanged", async () => {
    const { post, cancelCalls } = setup();

    const answers = [
      await post(TAKEN_JOB, cancel("   ")),
      await post(TAKEN_JOB, cancel("x".repeat(301))),
    ];

    for (const response of answers) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(cancelCalls()).toEqual([]);
  });

  it("given a done job, when it is canceled, then the answer is 409 `illegal_status_change` with the text that the job is done", async () => {
    const { post, push } = setup();

    const response = await post(DONE_JOB, cancel());

    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect([error.code, error.message]).toEqual(["illegal_status_change", "This job is done"]);
    expect(push.sent).toEqual([]);
  });

  it("given the tech who holds the job, when they cancel it, then it is refused with 403 and the job is unchanged", async () => {
    const { post, cancelCalls } = setup();

    const response = await post(TAKEN_JOB, cancel(), "ann");

    expect(response.status).toBe(403);
    expect(cancelCalls()).toEqual([]);
  });

  it("given no such job, when it is canceled, then the answer is 404 not_found", async () => {
    const response = await setup().post(MISSING_JOB, cancel());
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given a tech without job.cancel, when they cancel, then the answer is 403 and the database is not called", async () => {
    const { post, db } = setup();
    const response = await post(JOB, cancel(), "ann");
    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given someone with job.cancel but not job.view_all, when they cancel, then the answer is 403 and the database is not called", async () => {
    const { post, db } = setup();
    const response = await post(JOB, cancel(), "canceler");
    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they cancel, then the answer is 404 and the database is not called", async () => {
    const { post, db } = setup();
    const response = await post(JOB, { ...cancel(), businessId: OTHER_BUSINESS });
    expect(response.status).toBe(404);
    expect(db.calls).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185)
  it("given an owner, when they cancel a new job, then the answer's job carries its number", async () => {
    const { post } = setup();

    const response = await post(JOB, cancel());

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { number?: number } };
    expect(answer.job.number).toBe(1042);
  });
});
