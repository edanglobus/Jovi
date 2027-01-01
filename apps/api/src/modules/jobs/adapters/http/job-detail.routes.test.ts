// Spec: agent-os/specs/2026-12-18-2000-web-job-detail (B157)
// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (B255)
// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187): quotedPriceCents and jobPercent
// Spec: agent-os/specs/2026-12-19-0410-give-back-reason (B198): givenBack
// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs (B297): declinedTechIds
// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310): jobType price range
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273): jobTypeId and the two lengths
// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits (B692): when its emails wait or failed
import { readFileSync } from "node:fs";
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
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
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const OFFERED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const BARE_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const GIVEN_BACK_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const LEFT_TECH_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const CARL = "0193b6a0-7c00-7000-8000-0000000000a4";
const WAITING_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e1";
const REASON = "Customer asked to move it to next week.";

const callers: Record<string, Caller> = {
  owner: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all", "customer.view"] } },
  tech: { userId: DANI, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  office: { userId: MIKE, businesses: { [BUSINESS]: ["job.view_all"] } },
  otherOwner: {
    userId: OLIVE,
    businesses: { [OTHER_BUSINESS]: ["job.view_all", "customer.view"] },
  },
};

const savedDetail = {
  id: JOB,
  business_id: BUSINESS,
  number: 1043,
  status: "accepted",
  urgent: false,
  scheduled_at: null,
  created_at: "2026-12-18T14:36:00+00:00",
  lead_source: "google",
  job_type_id: REKEY,
  duration_minutes: 90,
  job_type: {
    name: "Water heater repair",
    icon: "wrench",
    price_min_cents: 18000,
    price_max_cents: 42000,
    duration_minutes: 60,
  },
  tech_id: DANI,
  tech_name: "Dani",
  quoted_price_cents: 18000,
  tax_basis_points: null,
  job_percent: 40,
  customer: {
    id: CUSTOMER,
    name: "John Reed",
    phone: "+13475550190",
    address: "7101 Shore Rd, Bay Ridge 11209",
    notes: "Has a dog",
  },
  custom_field_list: [
    { key: "car_make", label: "Car make", value: "Honda" },
    { key: "year", label: "Year", value: 2019 },
    { key: "all_keys_lost", label: "All keys lost", value: false },
  ],
  open_offers: [],
  declined_tech_ids: [],
  given_back: null,
  customer_not_told: true,
  receipt: null,
  receipt_waits_until: null,
  receipt_failed_at: null,
  review_request_waits_until: null,
  timeline: [
    { from_status: null, to_status: "new", by_name: "Olive", at: "2026-12-18T14:36:00+00:00" },
    {
      from_status: "new",
      to_status: "offered",
      by_name: "Olive",
      at: "2026-12-18T14:36:30.123456+00:00",
    },
    {
      from_status: "offered",
      to_status: "accepted",
      by_name: "Dani",
      at: "2026-12-18T14:40:00+00:00",
    },
  ],
};

const offeredDetail = {
  ...savedDetail,
  id: OFFERED_JOB,
  status: "offered",
  tech_id: null,
  tech_name: null,
  open_offers: [
    { tech_id: DANI, tech_name: "Dani", sent_at: "2026-12-18T14:36:30.123456+00:00" },
    { tech_id: MIKE, tech_name: "Mike", sent_at: "2026-12-18T14:38:00+00:00" },
  ],
  declined_tech_ids: [CARL],
  timeline: savedDetail.timeline.slice(0, 2),
};

/** No job percent and no quoted price. */
const bareDetail = { ...savedDetail, id: BARE_JOB, quoted_price_cents: null, job_percent: null };

/** Dani gave it back; it waits for a tech again. */
const givenBackDetail = {
  ...savedDetail,
  id: GIVEN_BACK_JOB,
  status: "new",
  tech_id: null,
  tech_name: null,
  given_back: { tech_name: "Dani", reason: REASON, at: "2026-12-18T16:12:00.654321+00:00" },
};

/** Given back by a tech who is no longer a member. */
const leftTechDetail = {
  ...givenBackDetail,
  id: LEFT_TECH_JOB,
  given_back: { ...givenBackDetail.given_back, tech_name: null },
};

/** Done; both of its emails wait for the next UTC day. */
const waitingDetail = {
  ...savedDetail,
  id: WAITING_JOB,
  status: "done",
  receipt_waits_until: "2026-12-27T00:01:00+00:00",
  review_request_waits_until: "2026-12-27T00:01:00+00:00",
};

const savedDetails: Record<string, unknown> = {
  [JOB]: savedDetail,
  [OFFERED_JOB]: offeredDetail,
  [BARE_JOB]: bareDetail,
  [GIVEN_BACK_JOB]: givenBackDetail,
  [LEFT_TECH_JOB]: leftTechDetail,
  [WAITING_JOB]: waitingDetail,
};

function setup() {
  const db = createFakeDb((_text, params) => {
    const job = savedDetails[String(params[1])];
    return [{ answer: job ? { outcome: "found", job } : { outcome: "not_found" } }];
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
  const get = (job: string, business = BUSINESS, token = "owner") =>
    app.request(`/v1/jobs/${job}?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}", () => {
  it("given an owner with job.view_all and customer.view, when they read a job of their business, then they get 200 with the job, its job type, tech name, customer and timeline", async () => {
    const { get, db } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      job: {
        id: JOB,
        number: 1043,
        businessId: BUSINESS,
        status: "accepted",
        urgent: false,
        scheduledAt: null,
        createdAt: "2026-12-18T14:36:00.000Z",
        nextTimeNote: null,
        cancelReason: null,
        thanks: null,
        lateSince: null,
        techPhone: null,
        leadSource: "google",
        jobTypeId: REKEY,
        durationMinutes: 90,
        jobType: {
          name: "Water heater repair",
          icon: "wrench",
          priceMinCents: 18000,
          priceMaxCents: 42000,
          durationMinutes: 60,
        },
        techId: DANI,
        techName: "Dani",
        quotedPriceCents: 18000,
        taxBasisPoints: null,
        jobPercent: 40,
        customer: {
          id: CUSTOMER,
          name: "John Reed",
          phone: "+13475550190",
          address: "7101 Shore Rd, Bay Ridge 11209",
          notes: "Has a dog",
        },
        customFieldList: savedDetail.custom_field_list,
        openOffers: [],
        declinedTechIds: [],
        givenBack: null,
        imported: null,
        customerNotTold: true,
        receiptWaitsUntil: null,
        receipt: null,
        receiptFailedAt: null,
        reviewRequestWaitsUntil: null,
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Olive", at: "2026-12-18T14:36:00.000Z" },
          {
            fromStatus: "new",
            toStatus: "offered",
            byName: "Olive",
            at: "2026-12-18T14:36:30.123Z",
          },
          {
            fromStatus: "offered",
            toStatus: "accepted",
            byName: "Dani",
            at: "2026-12-18T14:40:00.000Z",
          },
        ],
      },
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
  });

  it("Given a job with custom fields, when the owner reads the job detail, then the answer lists each filled field's label and value in the job type's order", async () => {
    const { get } = setup();

    const response = await get(JOB);

    const { job } = (await response.json()) as { job: { customFieldList: unknown } };
    expect(job.customFieldList).toEqual(savedDetail.custom_field_list);
  });

  it("given an offered job with open offers to Dani and Mike, when the owner reads it, then openOffers lists both with techId, techName and sentAt, oldest first", async () => {
    const { get } = setup();

    const response = await get(OFFERED_JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: { openOffers: unknown } };
    expect(job.openOffers).toEqual([
      { techId: DANI, techName: "Dani", sentAt: "2026-12-18T14:36:30.123Z" },
      { techId: MIKE, techName: "Mike", sentAt: "2026-12-18T14:38:00.000Z" },
    ]);
  });

  it("Given an offered job where Carl declined, when the owner reads it, then declinedTechIds is [Carl]", async () => {
    const { get } = setup();

    const response = await get(OFFERED_JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: { declinedTechIds: unknown } };
    expect(job.declinedTechIds).toEqual([CARL]);
  });

  it("given an owner with customer.view, when they read a job, then customer.id is the job's customer id", async () => {
    const { get } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: { customer: { id?: string } | null } };
    expect(job.customer?.id).toBe(CUSTOMER);
  });

  it("given a caller without job.view_all, when they read a job, then 403 permission_denied and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "tech");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a business the caller is not in, when they read a job, then 404 and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(JOB, OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });

  it("given no such job in the business, when it is read, then 404 not_found", async () => {
    const { get } = setup();

    const response = await get(MISSING_JOB);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("Given an open job with a quoted price of $180 and a job percent of 40, when the owner reads its detail, then it shows quotedPriceCents 18000 and jobPercent 40", async () => {
    const { get } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect([job.status, job.quotedPriceCents, job.jobPercent]).toEqual(["accepted", 18000, 40]);
  });

  it("Given a job with no job percent and no price, when the owner reads its detail, then jobPercent and quotedPriceCents are null", async () => {
    const { get } = setup();

    const response = await get(BARE_JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect(job).toMatchObject({ jobPercent: null, quotedPriceCents: null });
  });

  it("Given a person without job.view_all, when they read a job detail, then quotedPriceCents and jobPercent are not shown to them (403 as before)", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "tech");

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(text).not.toContain("quotedPriceCents");
    expect(text).not.toContain("jobPercent");
    expect(db.calls).toHaveLength(0);
  });

  it("given a job id that is not a uuid, when it is read, then 400 validation_failed", async () => {
    const { get } = setup();

    const response = await get("nope");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
  });

  it("Given a job a tech gave back, when the owner reads the job detail, then givenBack has the tech's name, the reason word for word and the hand-back time", async () => {
    const { get } = setup();

    const response = await get(GIVEN_BACK_JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect(job.givenBack).toEqual({
      techName: "Dani",
      reason: REASON,
      at: "2026-12-18T16:12:00.654Z",
    });
  });

  it("Given a job never given back, when the owner reads the job detail, then givenBack is null", async () => {
    const { get } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect(job).toHaveProperty("givenBack", null);
  });

  it("Given a tech who gave a job back and is no longer a member, when the owner reads the job detail, then givenBack.techName is null and the reason still shows", async () => {
    const { get } = setup();

    const response = await get(LEFT_TECH_JOB);

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect(job.givenBack).toMatchObject({ techName: null, reason: REASON });
  });

  it("Given a tech, when they read a given-back job's detail, then they get 403 permission_denied and no reason", async () => {
    const { get, db } = setup();

    const response = await get(GIVEN_BACK_JOB, BUSINESS, "tech");

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toContain(REASON);
    expect(db.calls).toHaveLength(0);
  });

  it("Given an office user with job.view_all but no customer.view, when they read the job detail, then givenBack shows the reason", async () => {
    const { get } = setup();

    const response = await get(GIVEN_BACK_JOB, BUSINESS, "office");

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect(job.givenBack).toMatchObject({ reason: REASON });
  });

  it("Given an owner of business B, when they read business A's given-back job, then they get 404", async () => {
    const { get } = setup();

    const response = await get(GIVEN_BACK_JOB, BUSINESS, "otherOwner");

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(REASON);
  });

  it("Given `GET /v1/jobs/{jobId}`, when the owner reads an open job, then the answer has the job type's range and `openapi.yaml` shows the two fields", async () => {
    const { get } = setup();
    const committed = new URL("../../../../../openapi.yaml", import.meta.url);

    const response = await get(JOB);
    const doc = parse(readFileSync(committed, "utf8"));

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as { job: Record<string, unknown> };
    expect(job.jobType).toEqual({
      name: "Water heater repair",
      icon: "wrench",
      priceMinCents: 18000,
      priceMaxCents: 42000,
      durationMinutes: 60,
    });
    const answer = doc.paths["/v1/jobs/{jobId}"].get.responses["200"].content["application/json"];
    const jobType = answer.schema.properties.job.properties.jobType;
    expect(Object.keys(jobType.properties)).toEqual(
      expect.arrayContaining(["priceMinCents", "priceMaxCents"]),
    );
    expect(jobType.required).toEqual(expect.arrayContaining(["priceMinCents", "priceMaxCents"]));
  });

  it("Given the owner of business A, when they read a job of business A, then the range is of that job's own job type only; a job id of business B answers 404 `not_found` (B157)", async () => {
    const { get, db } = setup();

    const own = await get(JOB);
    const otherBusinessJob = await get(MISSING_JOB);

    expect(own.status).toBe(200);
    const { job } = (await own.json()) as { job: { jobType: Record<string, unknown> } };
    expect(job.jobType).toMatchObject({ priceMinCents: 18000, priceMaxCents: 42000 });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
    expect(otherBusinessJob.status).toBe(404);
    expect((await errorOf(otherBusinessJob)).code).toBe("not_found");
  });

  it("Given a person without `job.view_all`, when they read a job detail, then it answers 403 `permission_denied` (B157, unchanged)", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "tech");

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toContain("priceMinCents");
    expect(db.calls).toHaveLength(0);
  });

  it("Given a Rekey job (type 60 min) with length 90, when the owner reads getJobDetail, then the answer has its jobTypeId, durationMinutes 90 and jobType.durationMinutes 60", async () => {
    const { get } = setup();
    const committed = new URL("../../../../../openapi.yaml", import.meta.url);

    const response = await get(JOB);
    const doc = parse(readFileSync(committed, "utf8"));

    expect(response.status).toBe(200);
    const { job } = (await response.json()) as {
      job: { jobTypeId: string; durationMinutes: number; jobType: { durationMinutes: number } };
    };
    expect([job.jobTypeId, job.durationMinutes, job.jobType.durationMinutes]).toEqual([
      REKEY,
      90,
      60,
    ]);
    const answer = doc.paths["/v1/jobs/{jobId}"].get.responses["200"].content["application/json"];
    const shown = answer.schema.properties.job;
    expect(shown.required).toEqual(expect.arrayContaining(["jobTypeId", "durationMinutes"]));
    expect(shown.properties.jobType.required).toEqual(expect.arrayContaining(["durationMinutes"]));
  });
});

describe("GET /v1/jobs/{jobId} of a done job whose emails wait (B692)", () => {
  const marks = {
    receiptWaitsUntil: "2026-12-27T00:01:00.000Z",
    receiptFailedAt: null,
    reviewRequestWaitsUntil: "2026-12-27T00:01:00.000Z",
  };

  it("Given a tech, when they ask for the detail, then they are refused as before; the owner reads when the emails go out", async () => {
    const { get, db } = setup();

    const refused = await get(WAITING_JOB, BUSINESS, "tech");
    const askedForTech = db.calls.length;
    const shown = await get(WAITING_JOB);

    expect(refused.status).toBe(403);
    const text = await refused.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/waitsUntil|failedAt/i);
    expect(askedForTech).toBe(0);
    expect(shown.status).toBe(200);
    expect(((await shown.json()) as { job: unknown }).job).toMatchObject(marks);
  });

  it("Given an owner of business B, when they read A's job, then 404; its own owner reads when the emails go out", async () => {
    const { get } = setup();

    const refused = await get(WAITING_JOB, BUSINESS, "otherOwner");
    const shown = await get(WAITING_JOB);

    expect(refused.status).toBe(404);
    expect(await refused.text()).not.toMatch(/waitsUntil|failedAt/i);
    expect(((await shown.json()) as { job: unknown }).job).toMatchObject(marks);
  });
});
