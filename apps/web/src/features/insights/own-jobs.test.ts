// An owner's own jobs in the payroll card: no tech and no share (B964).
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { TechPay } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { techPayRows } from "./tech-pay";

const numbers = { jobsDone: 3, revenueCents: 30_000, partsPaidBackCents: 0 };
const pay = {
  month: "2026-12",
  techs: [
    { techId: "dani", name: "Dani Levi", ...numbers, shareCents: 10_500 },
    { techId: "olive", name: "Olive Carter", ...numbers, shareCents: 0 },
  ],
  total: { ...numbers, jobsDone: 6, revenueCents: 60_000, shareCents: 10_500 },
} as TechPay;

describe("the owner's own jobs in tech pay", () => {
  it("Given the owner did jobs too, then their row says Owned by you with no split, and a tech's is as before", () => {
    expect(techPayRows(pay, "olive")).toMatchObject([
      { name: "Dani Levi", share: "$105.00" },
      { name: "Owned by you", share: "No split", revenue: "$300.00" },
    ]);
  });
});
