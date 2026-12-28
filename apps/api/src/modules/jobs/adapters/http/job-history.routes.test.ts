// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B901)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000d9";

const callers: Record<string, Caller> = {
  owner: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all"] } },
  tech: { userId: DANI, businesses: { [BUSINESS]: ["job.accept", "job.close"] } },
};

function setup() {
  const db = createFakeDb((text, params) => {
    if (!text.includes("jobs.job_history($1, $2)") || params[1] !== JOB)
      return [{ answer: { outcome: "not_found" } }];
    const events = [
      { at: "2026-12-18T15:00:00.123456+00:00", to: "arrived", by_name: null },
      { at: "2026-12-18T14:00:00+00:00", to: "new", by_name: "Olive" },
    ];
    // The database never sends a point; if it did, the API drops it.
    return [{ answer: { outcome: "found", events: events.map((one) => ({ ...one, lat: 40.1 })) } }];
  });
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
  const ask = (job = JOB, { business = BUSINESS, token = "owner" } = {}) =>
    app.request(`/v1/jobs/${job}/history?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { ask, db };
}

const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("GET /v1/jobs/{jobId}/history", () => {
  it("Given a job with steps, when the owner asks, then each has when, which step and who, newest first, and no point", async () => {
    const { ask, db } = setup();

    const response = await ask();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      events: [
        { at: "2026-12-18T15:00:00.123Z", to: "arrived", byName: null },
        { at: "2026-12-18T14:00:00.000Z", to: "new", byName: "Olive" },
      ],
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
  });

  it("Given a job that is not there or not live, then 404 not_found", async () => {
    const response = await setup().ask(MISSING_JOB);

    expect([response.status, await codeOf(response)]).toEqual([404, "not_found"]);
  });

  it("Given a tech, then 403 and the database is not asked", async () => {
    const { ask, db } = setup();

    const response = await ask(JOB, { token: "tech" });

    expect([response.status, await codeOf(response)]).toEqual([403, "permission_denied"]);
    expect(db.calls).toHaveLength(0);
  });

  it("Given a business the caller is not in, then 404 and the database is not asked", async () => {
    const { ask, db } = setup();

    const response = await ask(JOB, { business: OTHER_BUSINESS });

    expect([response.status, await codeOf(response)]).toEqual([404, "not_found"]);
    expect(db.calls).toHaveLength(0);
  });
});
