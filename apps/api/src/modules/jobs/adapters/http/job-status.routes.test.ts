// Specs: agent-os/specs/2026-12-14-0300-job-status, 2026-12-24-0640-saved-moves-own-id (B577; what the
// database keeps after a refusal is in job-status.routes.db.test.ts)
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
const ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const DANS_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const OLIVES_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const MIKES_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const MIKES_ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a5";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all", "job.update_status"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  viewer: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all"] } },
};

const savedJob = (status: string, techId = ANN) => ({
  id: JOB,
  business_id: BUSINESS,
  number: 1042,
  customer_id: CARLA,
  job_type_id: TYPE,
  status,
  tech_id: techId,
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
});

/** Whose job it is now, for the jobs that are not Ann's. */
const techNow: Record<string, string> = { [OLIVES_JOB]: OLIVE, [MIKES_JOB]: MIKE };

/** Answers like jobs.move_status. Ann's c2 and Mike's c6 are already arrived; c3 is Dan's. */
function moveAnswer(params: readonly unknown[]) {
  const [, job, status] = params;
  if ((job === ARRIVED_JOB || job === MIKES_ARRIVED_JOB) && status === "on_the_way") {
    return { outcome: "illegal" };
  }
  const tech = techNow[String(job)];
  if (tech) return { outcome: "moved", job: savedJob(String(status), tech) };
  if (job !== JOB && job !== ARRIVED_JOB && job !== DANS_JOB) return { outcome: "not_found" };
  return { outcome: "moved", job: savedJob(String(status)) };
}

function setup() {
  const db = createFakeDb((_text, params) => [{ answer: moveAnswer(params) }]);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const post = (job: string, body: unknown, token = "ann") =>
    app.request(`/v1/jobs/${job}/status`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  return { post, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const move = (status: string) => ({ businessId: BUSINESS, status });

describe("POST /v1/jobs/{jobId}/status", () => {
  it("given a tech with an accepted job, when they post on_the_way with a location, then they get 200 with the job on the way", async () => {
    const { post, db } = setup();
    const response = await post(JOB, {
      ...move("on_the_way"),
      location: { lat: 30.27, lng: -97.74, accuracyMeters: 12 },
    });
    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { status: string; stuck: boolean } };
    expect(answer.job).toMatchObject({ status: "on_the_way", stuck: false });
    expect(db.calls[0]).toMatchObject({
      userId: ANN,
      params: [BUSINESS, JOB, "on_the_way", 30.27, -97.74, 12],
    });
  });

  it("given an illegal jump, when the tech posts status, then the answer is 409 illegal_status_change", async () => {
    const response = await setup().post(ARRIVED_JOB, move("on_the_way"));
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it("given a status other than on_the_way or arrived, or a bad location, when posted, then the answer is 400", async () => {
    const { post, db } = setup();
    const done = await post(JOB, move("done"));
    const offMap = await post(JOB, { ...move("arrived"), location: { lat: 91, lng: 0 } });
    expect([done.status, offMap.status]).toEqual([400, 400]);
    expect((await errorOf(done)).details?.map((detail) => detail.path)).toEqual(["status"]);
    expect(db.calls).toEqual([]);
  });

  it("given a caller without job.update_status, when they post status, then the answer is 403", async () => {
    const { post, db } = setup();
    const response = await post(JOB, move("arrived"), "viewer");
    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given the owner on a tech's job, when they post status, then they get 200 (8.6: the owner moves statuses too)", async () => {
    const { post, db } = setup();
    const response = await post(DANS_JOB, move("on_the_way"), "olive");
    expect(response.status).toBe(200);
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  it("given a business the caller is not in, or another tech's job, when they post status, then the answer is 404", async () => {
    const { post } = setup();
    const otherBusiness = await post(JOB, { ...move("arrived"), businessId: OTHER_BUSINESS });
    const unseen = await post("0193b6a0-7c00-7000-8000-0000000000c9", move("arrived"));
    expect([otherBusiness.status, unseen.status]).toEqual([404, 404]);
  });

  // Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185)
  it("given a tech, when they move their job on the way, then the answer's job carries its number", async () => {
    const { post } = setup();

    const response = await post(JOB, move("on_the_way"));

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { number?: number } };
    expect(answer.job.number).toBe(1042);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
describe("a move is for the tech the person saw", () => {
  const oliveMoves = (job: string, more: Record<string, unknown> = {}) =>
    setup().post(job, { ...move("on_the_way"), ...more }, "olive");

  it("Given Olive's own job, when she moves it with her id as `techId`, then it moves", async () => {
    const response = await oliveMoves(OLIVES_JOB, { techId: OLIVE });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ job: { status: "on_the_way", techId: OLIVE } });
  });

  it("Given a job that is Mike's now, when Olive moves it with her id, then 409 `job_tech_changed`, and the answer does not say who has it", async () => {
    const response = await oliveMoves(MIKES_JOB, { techId: OLIVE });

    expect(response.status).toBe(409);
    expect(await response.clone().text()).not.toContain(MIKE);
    expect((await errorOf(response)).code).toBe("job_tech_changed");
  });

  it("Given Mike's job, when Olive moves it with no `techId`, then it moves, as today", async () => {
    const response = await oliveMoves(MIKES_JOB);

    expect(response.status).toBe(200);
  });

  it("Given Mike's arrived job, when Olive sends on the way with her id, then 409 `illegal_status_change`", async () => {
    const response = await oliveMoves(MIKES_ARRIVED_JOB, { techId: OLIVE });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it("Given Olive's own job, when she moves it with her id in upper case, then it moves", async () => {
    const response = await oliveMoves(OLIVES_JOB, { techId: OLIVE.toUpperCase() });

    expect(response.status).toBe(200);
  });
});
