import { describe, expect, it } from "vitest";
import {
  acceptOffer,
  apiRoutes,
  assignJob,
  declineOffer,
  getOffer,
  offerViewSchema,
  sendOffers,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const TECH = "0193b6a0-7c00-7000-8000-0000000000a1";

describe("dispatch contract", () => {
  it("given no techIds, when the send body is parsed, then it means everyone who can accept", () => {
    expect(sendOffers.body.parse({ businessId: BUSINESS })).toEqual({ businessId: BUSINESS });
  });

  it("given an empty or bad techIds list, when the send body is parsed, then it fails", () => {
    expect(sendOffers.body.safeParse({ businessId: BUSINESS, techIds: [] }).success).toBe(false);
    expect(sendOffers.body.safeParse({ businessId: BUSINESS, techIds: ["x"] }).success).toBe(false);
  });

  it("given an offer view, when it is parsed, then address, notes, custom fields and customer are dropped", () => {
    const view = offerViewSchema.parse({
      jobId: TECH,
      businessId: BUSINESS,
      jobType: { name: "Lockout", icon: "key" },
      urgent: true,
      scheduledAt: null,
      sentAt: "2026-12-14T00:00:00.000Z",
      state: "open",
      address: "1 Main St",
      notes: "gate 1234",
      customFields: { car: "Civic" },
      customer: { phone: "+15551234567" },
    });
    expect(Object.keys(view).sort()).toEqual(
      ["businessId", "jobId", "jobType", "scheduledAt", "sentAt", "state", "urgent"].sort(),
    );
  });

  it("given the API routes, when they are listed, then the five dispatch routes are there with their actions", () => {
    expect(apiRoutes).toEqual(
      expect.arrayContaining([sendOffers, assignJob, getOffer, acceptOffer, declineOffer]),
    );
    expect([sendOffers, assignJob].map((route) => route.access)).toEqual([
      "job.assign",
      "job.assign",
    ]);
    expect([getOffer, acceptOffer, declineOffer].map((route) => route.access)).toEqual([
      "job.accept",
      "job.accept",
      "job.accept",
    ]);
    expect(acceptOffer.errors.map((error) => error.code)).toContain("job_taken");
  });
});
