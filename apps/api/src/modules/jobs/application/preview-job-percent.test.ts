// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187), "API: job detail and percent
// preview". The use case with a fake repo. Assumed port (ports.ts):
//   JobPercentPreviewRepo.peek(userId, businessId, jobId) answers
//   { outcome: "ready", peek: JobPercentPeek } | { outcome: "not_found" | "illegal" }
// where JobPercentPeek is what is saved: the job's percent, the tech's own percent (null: none),
// the business default, the tech's name, the quoted price and the parts on the job.
import { describe, expect, it } from "vitest";
import type { JobPercentPeek, JobPercentPreviewRepo } from "./ports";
import { previewJobPercent } from "./preview-job-percent";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const peek = (parts: Partial<JobPercentPeek> = {}): JobPercentPeek => ({
  jobPercent: null,
  jobTypePercent: null,
  techOwns: false,
  jobTaxBasisPoints: null,
  techSharesTax: false,
  techPercent: 40,
  businessPercent: 35,
  techName: "Dani",
  quotedPriceCents: 18000,
  partsCents: 0,
  ...parts,
});

function setup(answer: Awaited<ReturnType<JobPercentPreviewRepo["peek"]>>) {
  const asked: unknown[][] = [];
  const previews: JobPercentPreviewRepo = {
    peek: async (...args) => {
      asked.push(args);
      return answer;
    },
  };
  const preview = (jobPercent?: number) =>
    previewJobPercent({ previews })(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      ...(jobPercent === undefined ? {} : { jobPercent }),
    });
  return { preview, asked };
}

const okValue = <T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!result.ok) throw new Error(`expected ok, got ${String(result.error)}`);
  return result.value;
};

describe("previewJobPercent", () => {
  it("Given a tech at 40%, a default of 35% and a job with no percent, when the owner asks the percent preview, then followPercent is 40, jobPercent null and percent 40", async () => {
    const { preview, asked } = setup({ outcome: "ready", peek: peek() });

    const result = okValue(await preview());

    expect(result).toMatchObject({ jobId: JOB, followPercent: 40, jobPercent: null, percent: 40 });
    expect(asked).toEqual([[OLIVE, BUSINESS, JOB]]);
  });

  it("Given a tech with no own percent and a default of 35%, when the owner asks the preview, then followPercent is 35", async () => {
    const { preview } = setup({ outcome: "ready", peek: peek({ techPercent: null }) });

    const result = okValue(await preview());

    expect(result.followPercent).toBe(35);
  });

  it("Given a job with no tech, when the owner asks the preview, then followPercent is the default and techName is null", async () => {
    const { preview } = setup({
      outcome: "ready",
      peek: peek({ techPercent: null, techName: null }),
    });

    const result = okValue(await preview());

    expect([result.followPercent, result.techName]).toEqual([35, null]);
  });

  it("Given a job at 50%, when the owner asks the preview without a percent, then percent is 50", async () => {
    const { preview } = setup({ outcome: "ready", peek: peek({ jobPercent: 50 }) });

    const result = okValue(await preview());

    expect([result.jobPercent, result.percent]).toEqual([50, 50]);
  });

  it("Given a job quoted $180 and jobPercent 40 asked, when the preview answers, then netCents 18000, techCutCents 7200 and businessKeepsCents 10800", async () => {
    const { preview } = setup({ outcome: "ready", peek: peek({ techPercent: null }) });

    const result = okValue(await preview(40));

    expect(result.percent).toBe(40);
    expect(result.split).toEqual({
      netCents: 18000,
      techCutCents: 7200,
      businessKeepsCents: 10800,
    });
  });

  it("Given a job quoted $180 with $20 parts and 40% asked, when the preview answers, then partsCents is 2000 and the split is of the $160 left", async () => {
    const { preview } = setup({ outcome: "ready", peek: peek({ partsCents: 2000 }) });

    const result = okValue(await preview(40));

    expect(result.partsCents).toBe(2000);
    expect(result.split).toEqual({ netCents: 16000, techCutCents: 6400, businessKeepsCents: 9600 });
  });

  it("Given a job quoted $1.99 and 35% asked, when the preview answers, then techCutCents 69 and businessKeepsCents 130 (the tech's part rounds toward zero, as the close)", async () => {
    const { preview } = setup({ outcome: "ready", peek: peek({ quotedPriceCents: 199 }) });

    const result = okValue(await preview(35));

    expect(result.split).toEqual({ netCents: 199, techCutCents: 69, businessKeepsCents: 130 });
  });

  it("Given a job with no quoted price, when the preview answers, then split is null", async () => {
    const { preview } = setup({ outcome: "ready", peek: peek({ quotedPriceCents: null }) });

    const result = okValue(await preview(40));

    expect([result.quotedPriceCents, result.split]).toEqual([null, null]);
  });

  it("Given a done or canceled job, when the owner asks the preview, then the error is illegal_status_change", async () => {
    const { preview } = setup({ outcome: "illegal" });

    const result = await preview();

    expect(result).toEqual({ ok: false, error: "illegal_status_change" });
  });

  it("Given a jobId that does not exist, a removed job or a job of another business, when the owner asks the preview, then the error is not_found", async () => {
    const { preview } = setup({ outcome: "not_found" });

    const result = await preview();

    expect(result).toEqual({ ok: false, error: "not_found" });
  });
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298): JobPercentPeek gains
// jobTypePercent; followPercent is the job type's percent, else the tech's, else the default.
describe("previewJobPercent with a job type percent", () => {
  it("Given an open job of a type with 40%, tech 30%, no job percent, when the owner asks `previewJobPercent`, then `followPercent` is 40 and `percent` is 40", async () => {
    const { preview } = setup({
      outcome: "ready",
      peek: { ...peek({ techPercent: 30 }), jobTypePercent: 40, techOwns: false } as JobPercentPeek,
    });

    const result = okValue(await preview());

    expect([result.followPercent, result.percent]).toEqual([40, 40]);
  });

  it("Given an open job of a type with no percent, tech 30%, when the owner asks `previewJobPercent`, then `followPercent` is 30", async () => {
    const { preview } = setup({
      outcome: "ready",
      peek: {
        ...peek({ techPercent: 30 }),
        jobTypePercent: null,
        techOwns: false,
      } as JobPercentPeek,
    });

    const result = okValue(await preview());

    expect(result.followPercent).toBe(30);
  });
});

// Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
describe("previewJobPercent when the tech is an owner", () => {
  it("Given a job percent and a typed percent, then both percents are 0 and the business keeps it all", async () => {
    const { preview } = setup({
      outcome: "ready",
      peek: { ...peek({ jobPercent: 50, quotedPriceCents: 20000, partsCents: 0 }), techOwns: true },
    });

    const result = okValue(await preview(40));

    expect([result.followPercent, result.percent]).toEqual([0, 0]);
    expect(result.split).toEqual({ netCents: 20000, techCutCents: 0, businessKeepsCents: 20000 });
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (B718)
describe("previewJobPercent with tax", () => {
  it("Given a job with a rate, when the business splits the tax, then the tech's cut has their part of it; else it is as without tax", async () => {
    const cutOf = async (techSharesTax: boolean) => {
      const { preview } = setup({
        outcome: "ready",
        peek: peek({ quotedPriceCents: 10000, jobTaxBasisPoints: 800, techSharesTax }),
      });
      return okValue(await preview()).split;
    };

    expect(await cutOf(false)).toMatchObject({ techCutCents: 4000, businessKeepsCents: 6000 });
    expect(await cutOf(true)).toMatchObject({ techCutCents: 4320, businessKeepsCents: 5680 });
  });
});
