// Spec: agent-os/specs/2026-12-27-1346-settle-like-people (B865), "those jobs show under it".
import type { JobsToSettle, JobToSettle } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleWhy } from "./settle-why";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const LOOK = {
  timeZone: "America/New_York",
  now: new Date("2026-12-27T15:00:00Z"),
  actions: ["customer.view"],
};

const job = (index: number, cents: number): JobToSettle => ({
  jobId: `0193b6a0-7c00-7000-8000-00000000010${index}`,
  jobNumber: 1000 + index,
  jobTypeName: "Rekey",
  customerName: `Customer ${index}`,
  address: "23 Pine Rd",
  closedAt: "2026-12-26T16:10:00.000Z",
  techId: DANI,
  techName: "Dani",
  techPercent: 35,
  settledAt: null,
  bothOpen: false,
  cents,
  owes: "tech",
  invoice: null,
});
/** Dani's group, with as many jobs as asked for, $100 each. */
const list = (jobs: number): Pick<JobsToSettle, "groups"> => ({
  groups: [
    {
      kind: "tech",
      techId: DANI,
      techName: "Dani",
      settledAt: null,
      totalCents: jobs * -10_000,
      jobCount: jobs,
      jobs: Array.from({ length: jobs }, (_, index) => job(index, -10_000)),
    },
  ],
});

describe("why a settle-up is this much", () => {
  it("Given the jobs add up to the amount asked about, then they show", () => {
    const why = settleWhy(list(2) as JobsToSettle, { techId: DANI, balanceCents: -20_000 }, LOOK);

    expect(why).toMatchObject({ count: 2, more: 0 });
    expect(why?.jobs).toHaveLength(2);
    expect(why?.jobs[0]).toMatchObject({ title: "Customer 0", amount: { text: "$100.00" } });
  });

  it("Given 7 jobs, then 5 show and it says 2 more", () => {
    const why = settleWhy(list(7) as JobsToSettle, { techId: DANI, balanceCents: -70_000 }, LOOK);

    expect(why).toMatchObject({ count: 7, more: 2 });
    expect(why?.jobs).toHaveLength(5);
  });

  it.each([
    ["another sum", list(2), DANI, -20_001],
    ["a tech with no jobs listed", list(2), MIKE, -20_000],
    ["no answer", undefined, DANI, -20_000],
    ["a refused read", { refused: true }, DANI, -20_000],
  ])("Given %s, then no jobs show", (_, answer, techId, balanceCents) => {
    expect(settleWhy(answer as JobsToSettle, { techId, balanceCents }, LOOK)).toBeNull();
  });
});
