import { describe, expect, it } from "vitest";
import { createBusiness } from "../contract/identity";
import { partLineSchema } from "../contract/jobs";
import {
  DEFAULT_TECH_PERCENT,
  HELD_READ_MS,
  INVITE_DAYS,
  MAX_CLOSE_CENTS,
  MAX_PART_NAME,
  OFFER_ALERT_MINUTES,
} from "./limits";

describe("limits", () => {
  it("given the shared limits, when read, then they match the spec and the contract uses them", () => {
    expect(INVITE_DAYS).toBe(7);
    expect(DEFAULT_TECH_PERCENT).toBe(35);
    expect(MAX_CLOSE_CENTS).toBe(10_000_000);
    expect(OFFER_ALERT_MINUTES).toBe(5);

    const body = createBusiness.body?.parse({
      id: "0193b6a4-7c1e-7d2a-9f00-1a2b3c4d5e6f",
      name: "A",
      tradePack: "locksmith",
      timeZone: "UTC",
    });
    expect(body).toMatchObject({ defaultTechPercent: DEFAULT_TECH_PERCENT });
    const close = (costCents: number) =>
      partLineSchema.safeParse({ name: "Key", quantity: 1, costCents, paidBy: "tech" }).success;
    expect(close(MAX_CLOSE_CENTS)).toBe(true);
    expect(close(MAX_CLOSE_CENTS + 1)).toBe(false);
    const named = (length: number) =>
      partLineSchema.safeParse({
        name: "a".repeat(length),
        quantity: 1,
        costCents: 100,
        paidBy: "tech",
      }).success;
    expect([named(MAX_PART_NAME), named(MAX_PART_NAME + 1)]).toEqual([true, false]);
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("held reads", () => {
  it("Given rarely changing reads, when the apps hold them, then they hold them 5 minutes", () => {
    expect(HELD_READ_MS).toBe(5 * 60_000);
  });
});
