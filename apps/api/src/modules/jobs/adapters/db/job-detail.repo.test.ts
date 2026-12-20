// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310): the job type's range
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createJobDetailRepo } from "./job-detail.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const savedRow = (jobType: Record<string, unknown>) => ({
  id: JOB,
  business_id: BUSINESS,
  number: 1043,
  status: "new",
  urgent: false,
  scheduled_at: null,
  created_at: "2026-12-20T21:30:00+00:00",
  lead_source: null,
  job_type: jobType,
  tech_id: null,
  tech_name: null,
  quoted_price_cents: null,
  job_percent: null,
  customer: null,
  open_offers: [],
  declined_tech_ids: [],
  given_back: null,
  timeline: [],
});

const viewOf = async (jobType: Record<string, unknown>) => {
  const db = createFakeDb(() => [{ answer: { outcome: "found", job: savedRow(jobType) } }]);
  return createJobDetailRepo(db).view(OLIVE, BUSINESS, JOB);
};

describe("job detail repo (B310)", () => {
  it("Given the database row, when the repo maps it, then `jobType` is `{ name, icon, priceMinCents, priceMaxCents }` in cents", async () => {
    const ranged = {
      name: "Car lockout",
      icon: "car",
      price_min_cents: 9550,
      price_max_cents: 18500,
    };
    const empty = { ...ranged, price_min_cents: null, price_max_cents: null };

    const [withRange, withoutRange] = [await viewOf(ranged), await viewOf(empty)];

    expect(withRange).toMatchObject({ outcome: "found" });
    expect(withRange.outcome === "found" && withRange.job.jobType).toEqual({
      name: "Car lockout",
      icon: "car",
      priceMinCents: 9550,
      priceMaxCents: 18500,
    });
    expect(withoutRange.outcome === "found" && withoutRange.job.jobType).toEqual({
      name: "Car lockout",
      icon: "car",
      priceMinCents: null,
      priceMaxCents: null,
    });
  });
});
