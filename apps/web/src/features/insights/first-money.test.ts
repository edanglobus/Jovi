// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B959, picture 22): where the first jobs' money went.
import type { OwnerInsights } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { monthsBack } from "./months-back";
import { firstMoney } from "./owner";

type First = NonNullable<OwnerInsights["firstJobs"]>;
const first = (parts: Partial<First>): First =>
  ({
    jobsDone: 2,
    chargedCents: 98900,
    keptCents: 64300,
    jobs: [{ keptUnknown: false }],
    ...parts,
  }) as First;

describe("the first jobs' money", () => {
  it("Given charged and kept, then what went to techs and parts is the rest", () => {
    expect(firstMoney(first({}))?.rows.map(({ value }) => value)).toEqual(["$989", "$346", "$643"]);
    // Cents (B993): the lines still add up.
    const cents = firstMoney(first({ chargedCents: 20_000, keptCents: 11_050 }));
    expect(cents?.rows.map(({ value }) => value)).toEqual(["$200", "$89", "$111"]);
  });

  it("Given nothing charged, a loss, or a job from a file that doesn't say what was kept, then no split", () => {
    expect(firstMoney(first({ chargedCents: 0 }))).toBeNull();
    expect(firstMoney(first({ keptCents: -100 }))).toBeNull();
    const unknown = [{ keptUnknown: true }] as First["jobs"];
    expect(firstMoney(first({ jobs: unknown }))).toBeNull();
  });
});

describe("the months to look back at", () => {
  const month = (id: string, jobsDone: number) => ({
    month: id,
    revenueCents: 20000,
    jobsDone,
    averageCents: null,
    businessProfitCents: 10000,
    earningsCents: null,
  });
  it("Given two years, then each has its months, newest first, and the bar is a part of the busiest month", () => {
    const back = monthsBack([month("2027-01", 5), month("2026-12", 10)] as never, "2027-01");
    expect(back.map(({ year }) => year)).toEqual(["2027", "2026"]);
    expect(back[0]?.months[0]).toMatchObject({ name: "January", note: "so far", size: 0.5 });
    expect(back[1]?.months[0]).toMatchObject({ name: "December", note: null, size: 1 });
  });
});
