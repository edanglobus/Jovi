// B653: the contract of the four link routes.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md ("Contract")
import { describe, expect, it } from "vitest";
import { jobLinkRoutes, sendJobLink } from "./job-links";
import { jobDetailSchema } from "./jobs";
import { apiRoutes } from "./routes";

const businessId = "0b8f6a52-3f4f-4f3a-9d0e-1a2b3c4d5e6f";
const techId = "1b8f6a52-3f4f-4f3a-9d0e-1a2b3c4d5e6f";
const fits = (body: object) =>
  sendJobLink.body.safeParse({ businessId, techPercent: 40, ...body }).success;

describe("the job link contract", () => {
  it("Given the four link routes, when the API's routes are read, then each is in them", () => {
    expect(
      jobLinkRoutes.filter((route) => !(apiRoutes as readonly unknown[]).includes(route)),
    ).toEqual([]);
  });

  it("Given both `techId` and a name, or neither, when it is sent, then the body is refused", () => {
    const who = { name: "Rosa", phone: "+15125550100" };

    const answers = [fits(who), fits({ techId }), fits({ techId, ...who }), fits({})];

    expect(answers).toEqual([true, true, false, false]);
  });

  it("Given the job page's open offers, when the contract is read, then they count people with a working link", () => {
    expect(jobDetailSchema.shape.openOffers.description).toMatch(/link/i);
  });
});
