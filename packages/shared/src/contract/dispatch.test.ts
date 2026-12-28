import { describe, expect, it } from "vitest";
import {
  acceptOffer,
  apiRoutes,
  assignJob,
  declineOffer,
  getOffer,
  listMyOffers,
  listUnavailableTechs,
  measureOfferDistance,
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
      area: "Brooklyn",
      priceCents: 15000,
      keepPercent: 60,
      keepCents: 9000,
      usualKeep: null,
      address: "1 Main St",
      notes: "gate 1234",
      customFields: { car: "Civic" },
      customer: { phone: "+15551234567" },
    });
    expect(Object.keys(view).sort()).toEqual(
      [
        "area",
        "businessId",
        "jobId",
        "jobType",
        "scheduledAt",
        "sentAt",
        "state",
        "urgent",
        "priceCents",
        "keepPercent",
        "keepCents",
        "usualKeep",
      ].sort(),
    );
  });

  it("Given an offer from an older API with no money (B898), when the client reads it, then the money is null", () => {
    const older = {
      jobId: TECH,
      businessId: BUSINESS,
      jobType: { name: "Lockout", icon: "key" },
      urgent: true,
      scheduledAt: null,
      sentAt: "2026-12-14T00:00:00.000Z",
      state: "open",
      area: "Brooklyn",
    };
    const noMoney = { priceCents: null, keepPercent: null, keepCents: null, usualKeep: null };

    expect(getOffer.response.reads.parse({ offer: older })).toEqual({
      offer: { ...older, ...noMoney },
    });
    expect(listMyOffers.response.reads.parse({ offers: [older] })).toEqual({
      offers: [{ ...older, ...noMoney }],
    });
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

// Spec: agent-os/specs/2026-12-15-0800-unavailable-mark (acceptance "API").
describe("listUnavailableTechs contract", () => {
  it("given the contract, when `listUnavailableTechs` is read, then it is `GET /v1/unavailable-techs`, access `job.view_all`, answers 200 `{ techIds }` and lists 400 `validation_failed` and 404 `not_found`", () => {
    const route = listUnavailableTechs;

    const errors = route.errors.map((error) => `${error.status} ${error.code}`);
    const answer = route.response.schema.parse({ techIds: [TECH] });

    expect(route.method).toBe("get");
    expect(route.path).toBe("/v1/unavailable-techs");
    expect(route.access).toBe("job.view_all");
    expect(route.response.status).toBe(200);
    expect(answer).toEqual({ techIds: [TECH] });
    expect(errors).toEqual(expect.arrayContaining(["400 validation_failed", "404 not_found"]));
    expect(apiRoutes).toContain(listUnavailableTechs);
  });

  it("Given the contract, when measureOfferDistance is read, then it lists 404 not_found and 429 rate_limited (B62)", () => {
    expect(measureOfferDistance.errors.map((error) => `${error.status} ${error.code}`)).toEqual(
      expect.arrayContaining(["404 not_found", "429 rate_limited"]),
    );
  });
});

// Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs (acceptance "API").
describe("sendOffers contract (B297)", () => {
  it("Given the contract, when `sendOffers` is read, then its `techIds` description says a listed tech with an open offer gets it again, and no route is added", () => {
    const description = sendOffers.body.shape.techIds.description ?? "";

    const sameRoutes = apiRoutes.filter(
      (route) => route.method === sendOffers.method && route.path === sendOffers.path,
    );

    expect(description).toMatch(/open offer gets it again/);
    expect(description).toMatch(/new push/);
    expect(sameRoutes).toEqual([sendOffers]);
  });
});

// Spec: agent-os/specs/2026-12-20-2230-resend-push-cooldown (acceptance "Contract").
describe("sendOffers contract (B309)", () => {
  it("Given the contract, when `sendOffers` is read, then its `techIds` description says an open offer sent less than 1 minute ago gets no new push, and no route is added", () => {
    const description = sendOffers.body.shape.techIds.description ?? "";

    const sameRoutes = apiRoutes.filter(
      (route) => route.method === sendOffers.method && route.path === sendOffers.path,
    );

    expect(description).toMatch(/new push/);
    expect(description).toMatch(/unless it was sent less than 1 minute ago/);
    expect(sameRoutes).toEqual([sendOffers]);
  });
});

// Spec: agent-os/specs/2026-12-22-1805-open-offers (B376)
describe("listMyOffers contract", () => {
  it("given the contract, when listMyOffers is read, then it is a GET for any signed-in person that answers the getOffer view", () => {
    expect([listMyOffers.method, listMyOffers.path, listMyOffers.access]).toEqual([
      "get",
      "/v1/my-offers",
      "signed_in",
    ]);
    expect(listMyOffers.response.schema.shape.offers.element).toBe(offerViewSchema);
    expect(apiRoutes).toContain(listMyOffers);
  });
});
