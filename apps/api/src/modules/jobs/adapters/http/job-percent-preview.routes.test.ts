// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187): GET
// /v1/jobs/{jobId}/percent-preview through createApp().request() on a fake database.
// Assumed database answer (one read, params [businessId, jobId], `select ... as answer`):
//   { outcome: "ready", job_percent, job_type_percent (B298), tech_percent (the tech's own,
//     null: none), business_percent, tech_name, quoted_price_cents, parts_cents }
//   | { outcome: "not_found" | "illegal" }
// The fake answers by job id, whatever the function is called.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const NOBODY = "0193b6a0-7c00-7000-8000-0000000000a9";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DEFAULT_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const NO_TECH_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const FIFTY_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const CHEAP_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const NO_PRICE_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";
const DONE_JOB = "0193b6a0-7c00-7000-8000-0000000000c7";
const CANCELED_JOB = "0193b6a0-7c00-7000-8000-0000000000c8";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const REMOVED_JOB = "0193b6a0-7c00-7000-8000-0000000000ca";
const PARTS_JOB = "0193b6a0-7c00-7000-8000-0000000000cb";
/** B298: Dani at 30%, the job's type at 40% (job_type_percent). */
const TYPE_JOB = "0193b6a0-7c00-7000-8000-0000000000cc";

const callers: Record<string, Caller> = {
  owner: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "job.view_all"] } },
  tech: { userId: DANI, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  nobody: { userId: NOBODY, businesses: {} },
};

/** Dani has her own 40%; the business default is 35%; $180 quoted, no parts, no job percent. */
const ready = (parts: Record<string, unknown> = {}) => ({
  outcome: "ready",
  job_percent: null,
  job_type_percent: null,
  tech_owns: false,
  tax_basis_points: null,
  tech_shares_tax: false,
  tech_percent: 40,
  business_percent: 35,
  tech_name: "Dani",
  quoted_price_cents: 18000,
  parts_cents: 0,
  ...parts,
});

const answers: Record<string, unknown> = {
  [JOB]: ready(),
  [DEFAULT_JOB]: ready({ tech_percent: null }),
  [NO_TECH_JOB]: ready({ tech_percent: null, tech_name: null }),
  [FIFTY_JOB]: ready({ job_percent: 50 }),
  [CHEAP_JOB]: ready({ quoted_price_cents: 199 }),
  [NO_PRICE_JOB]: ready({ quoted_price_cents: null }),
  [PARTS_JOB]: ready({ parts_cents: 2000 }),
  [TYPE_JOB]: ready({ tech_percent: 30, job_type_percent: 40, tech_owns: false }),
  [DONE_JOB]: { outcome: "illegal" },
  [CANCELED_JOB]: { outcome: "illegal" },
  [MISSING_JOB]: { outcome: "not_found" },
  [REMOVED_JOB]: { outcome: "not_found" },
};

function setup() {
  const db = createFakeDb((_text, params) => [
    { answer: answers[String(params[1])] ?? { outcome: "not_found" } },
  ]);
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
  const get = (
    job: string,
    {
      percent,
      business = BUSINESS,
      token = "owner",
    }: { percent?: string; business?: string; token?: string } = {},
  ) =>
    app.request(
      `/v1/jobs/${job}/percent-preview?businessId=${business}${percent === undefined ? "" : `&jobPercent=${percent}`}`,
      { headers: { authorization: `Bearer ${token}` } },
    );
  return { get, db };
}

interface Preview {
  jobId: string;
  jobPercent: number | null;
  followPercent: number;
  techName: string | null;
  percent: number;
  quotedPriceCents: number | null;
  partsCents: number;
  split: { netCents: number; techCutCents: number; businessKeepsCents: number } | null;
}

const previewOf = async (response: Response) =>
  ((await response.json()) as { preview: Preview }).preview;
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}/percent-preview", () => {
  it("Given a tech at 40%, a default of 35% and a job with no percent, when the owner asks the percent preview, then followPercent is 40, jobPercent null and percent 40", async () => {
    const { get, db } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    expect(await previewOf(response)).toEqual({
      jobId: JOB,
      jobPercent: null,
      followPercent: 40,
      techName: "Dani",
      percent: 40,
      quotedPriceCents: 18000,
      partsCents: 0,
      split: { netCents: 18000, techCutCents: 7200, businessKeepsCents: 10800 },
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
  });

  it("Given a tech with no own percent and a default of 35%, when the owner asks the preview, then followPercent is 35", async () => {
    const { get } = setup();

    const response = await get(DEFAULT_JOB);

    expect(response.status).toBe(200);
    expect((await previewOf(response)).followPercent).toBe(35);
  });

  it("Given a job with no tech, when the owner asks the preview, then followPercent is the default and techName is null", async () => {
    const { get } = setup();

    const response = await get(NO_TECH_JOB);

    expect(response.status).toBe(200);
    const preview = await previewOf(response);
    expect([preview.followPercent, preview.techName]).toEqual([35, null]);
  });

  it("Given a job at 50%, when the owner asks the preview without a percent, then percent is 50", async () => {
    const { get } = setup();

    const response = await get(FIFTY_JOB);

    expect(response.status).toBe(200);
    const preview = await previewOf(response);
    expect([preview.jobPercent, preview.percent]).toEqual([50, 50]);
  });

  it("Given a job quoted $180 and jobPercent 40 asked, when the preview answers, then netCents 18000, techCutCents 7200 and businessKeepsCents 10800", async () => {
    const { get } = setup();

    const response = await get(DEFAULT_JOB, { percent: "40" });

    expect(response.status).toBe(200);
    const preview = await previewOf(response);
    expect(preview.percent).toBe(40);
    expect(preview.split).toEqual({
      netCents: 18000,
      techCutCents: 7200,
      businessKeepsCents: 10800,
    });
  });

  it("Given a job quoted $180 with $20 parts and 40% asked, when the preview answers, then partsCents 2000 and netCents 16000, techCutCents 6400, businessKeepsCents 9600", async () => {
    const { get } = setup();

    const response = await get(PARTS_JOB, { percent: "40" });

    expect(response.status).toBe(200);
    const preview = await previewOf(response);
    expect(preview.partsCents).toBe(2000);
    expect(preview.split).toEqual({
      netCents: 16000,
      techCutCents: 6400,
      businessKeepsCents: 9600,
    });
  });

  it("Given a job quoted $1.99 and 35% asked, when the preview answers, then techCutCents 69 and businessKeepsCents 130 (the tech's part rounds toward zero, as the close)", async () => {
    const { get } = setup();

    const response = await get(CHEAP_JOB, { percent: "35" });

    expect(response.status).toBe(200);
    expect((await previewOf(response)).split).toEqual({
      netCents: 199,
      techCutCents: 69,
      businessKeepsCents: 130,
    });
  });

  it("Given a job with no quoted price, when the preview answers, then split is null", async () => {
    const { get } = setup();

    const response = await get(NO_PRICE_JOB, { percent: "40" });

    expect(response.status).toBe(200);
    expect((await previewOf(response)).split).toBeNull();
  });

  it.each(["37.5", "101", "-1", "x"])(
    'Given a jobPercent of 37.5, 101, -1 or "x" (%s), when the preview is asked, then 400 validation_failed',
    async (percent) => {
      const { get, db } = setup();

      const response = await get(JOB, { percent });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("Given an empty jobPercent in the query, when the preview is asked, then it is read as not sent", async () => {
    const { get } = setup();

    const response = await get(FIFTY_JOB, { percent: "" });

    expect(response.status).toBe(200);
    expect((await previewOf(response)).percent).toBe(50);
  });

  it.each([
    ["done", DONE_JOB],
    ["canceled", CANCELED_JOB],
  ])(
    "Given a done or canceled job (%s), when the owner asks the preview, then 409 illegal_status_change",
    async (_, job) => {
      const { get } = setup();

      const response = await get(job);

      expect(response.status).toBe(409);
      expect((await errorOf(response)).code).toBe("illegal_status_change");
    },
  );

  it.each([
    ["does not exist", MISSING_JOB],
    ["removed", REMOVED_JOB],
  ])(
    "Given a jobId that does not exist, a removed job or a job of another business (%s), when the owner asks the preview, then 404 not_found",
    async (_, job) => {
      const { get } = setup();

      const response = await get(job);

      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
    },
  );

  it("Given the preview, when it is asked, then nothing is written (no audit row, no ledger line)", async () => {
    const { get, db } = setup();

    const response = await get(JOB, { percent: "40" });

    expect(response.status).toBe(200);
    expect(db.calls).toHaveLength(1);
    const texts = db.calls.map((call) => call.text.toLowerCase());
    expect(
      texts.filter((text) => /insert|update|delete|audit|ledger\.|set_job_percent/.test(text)),
    ).toEqual([]);
  });
});

describe("percent preview permissions", () => {
  it("Given a tech of the business, when they ask the percent preview of any job, then 403 permission_denied", async () => {
    const { get, db } = setup();

    const response = await get(JOB, { token: "tech" });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("Given the owner of business A, when they ask the preview of a job in business B, then 404 not_found", async () => {
    const { get, db } = setup();

    const response = await get(JOB, { business: OTHER_BUSINESS });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("Given a signed-in person with no business, when they ask the preview, then 403 no_business", async () => {
    const { get } = setup();

    const response = await get(JOB, { token: "nobody" });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("no_business");
  });
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298): jobs.job_percent_peek also answers
// job_type_percent.
describe("GET /v1/jobs/{jobId}/percent-preview with a job type percent", () => {
  it("Given an open job of a type with 40%, tech 30%, no job percent, when the owner asks `previewJobPercent`, then `followPercent` is 40 and `percent` is 40", async () => {
    const { get } = setup();

    const response = await get(TYPE_JOB);

    expect(response.status).toBe(200);
    expect(await previewOf(response)).toMatchObject({ followPercent: 40, percent: 40 });
  });
});
