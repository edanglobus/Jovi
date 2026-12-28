// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310): the job type's range
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273): jobTypeId and the two lengths
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createJobDetailRepo } from "./job-detail.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e1";

const savedRow = (jobType: Record<string, unknown>, parts: Record<string, unknown> = {}) => ({
  id: JOB,
  business_id: BUSINESS,
  number: 1043,
  status: "new",
  urgent: false,
  scheduled_at: null,
  created_at: "2026-12-20T21:30:00+00:00",
  lead_source: null,
  job_type_id: REKEY,
  duration_minutes: 90,
  job_type: jobType,
  tech_id: null,
  tech_name: null,
  quoted_price_cents: null,
  tax_basis_points: null,
  job_percent: null,
  customer: null,
  custom_field_list: [],
  open_offers: [],
  declined_tech_ids: [],
  given_back: null,
  customer_not_told: false,
  receipt: null,
  receipt_waits_until: null,
  receipt_failed_at: null,
  review_request_waits_until: null,
  timeline: [],
  ...parts,
});

const viewOf = async (jobType: Record<string, unknown>, parts?: Record<string, unknown>) => {
  const job = savedRow(jobType, parts);
  const db = createFakeDb(() => [{ answer: { outcome: "found", job } }]);
  return createJobDetailRepo(db).view(OLIVE, BUSINESS, JOB);
};

describe("job detail repo (B310)", () => {
  it("Given the database row, when the repo maps it, then `jobType` is `{ name, icon, priceMinCents, priceMaxCents }` in cents", async () => {
    const ranged = {
      name: "Car lockout",
      icon: "car",
      price_min_cents: 9550,
      price_max_cents: 18500,
      duration_minutes: 60,
    };
    const empty = { ...ranged, price_min_cents: null, price_max_cents: null };

    const [withRange, withoutRange] = [await viewOf(ranged), await viewOf(empty)];

    expect(withRange).toMatchObject({ outcome: "found" });
    expect(withRange.outcome === "found" && withRange.job.jobType).toEqual({
      name: "Car lockout",
      icon: "car",
      priceMinCents: 9550,
      priceMaxCents: 18500,
      durationMinutes: 60,
    });
    expect(withoutRange.outcome === "found" && withoutRange.job.jobType).toEqual({
      name: "Car lockout",
      icon: "car",
      priceMinCents: null,
      priceMaxCents: null,
      durationMinutes: 60,
    });
  });
});

describe("job detail repo (B273)", () => {
  it("Given a job whose job type was edited later (a new type row, B112), when the owner reads it, then jobTypeId and jobType.durationMinutes are the job's own type row's", async () => {
    const ownRow = {
      name: "Rekey",
      icon: "key",
      price_min_cents: null,
      price_max_cents: null,
      duration_minutes: 60,
    };

    const found = await viewOf(ownRow);

    expect(found.outcome === "found" && found.job).toMatchObject({
      jobTypeId: REKEY,
      durationMinutes: 90,
      jobType: { durationMinutes: 60 },
    });
  });
});

// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits (B692)
describe("job detail repo (B692)", () => {
  const rekey = {
    name: "Rekey",
    icon: "key",
    price_min_cents: null,
    price_max_cents: null,
    duration_minutes: 60,
  };

  it("Given a done job whose emails wait or failed, when the repo maps it, then the three times are UTC, each in its own field, and null stays null", async () => {
    const marked = await viewOf(rekey, {
      status: "done",
      receipt_waits_until: "2026-12-27T00:01:00+00:00",
      receipt_failed_at: "2026-12-26T08:10:00.123456+00:00",
      review_request_waits_until: "2026-12-28T00:01:00+00:00",
    });
    const unmarked = await viewOf(rekey);

    expect(marked.outcome === "found" && marked.job).toMatchObject({
      receiptWaitsUntil: "2026-12-27T00:01:00.000Z",
      receiptFailedAt: "2026-12-26T08:10:00.123Z",
      reviewRequestWaitsUntil: "2026-12-28T00:01:00.000Z",
    });
    expect(unmarked.outcome === "found" && unmarked.job).toMatchObject({
      receiptWaitsUntil: null,
      receiptFailedAt: null,
      reviewRequestWaitsUntil: null,
    });
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902)
  it("Given a job that is late, when the repo reads it, then it says since when and the tech's phone; a null answer gives neither", async () => {
    const type = {
      name: "Rekey",
      icon: "key",
      price_min_cents: null,
      price_max_cents: null,
      duration_minutes: 60,
    };
    const answer = { outcome: "found", job: savedRow(type) };
    const read = (now: object) => {
      const db = createFakeDb(() => [{ answer, ...now }]);
      return createJobDetailRepo(db).view(OLIVE, BUSINESS, JOB);
    };

    const now = { late_since: "2026-12-20T21:30:00+00:00", tech_phone: "+12025550901" };
    expect(await read({ now })).toMatchObject({
      job: { lateSince: "2026-12-20T21:30:00.000Z", techPhone: "+12025550901" },
    });
    expect(await read({ now: null })).toMatchObject({ job: { lateSince: null, techPhone: null } });
  });
});
