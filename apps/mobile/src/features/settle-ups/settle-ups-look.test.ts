// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Money and Insights on the phone", B912): the words of
// Settle-ups and One settle-up. What they sum and group is in settle-ups.test.ts.
import type { SettleUp, SettleUpDetail } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settledJobLook, settleUpMonths, settleUpPage, settleUpPeople } from "./settle-ups-look";

const ZONE = "America/Chicago";
const NOW = new Date("2026-12-29T18:00:00.000Z");
const settleUp = (id: string, techName: string, amountCents: number, jobs = 5): SettleUp =>
  ({
    id,
    techId: techName,
    techName,
    amountCents,
    jobs,
    firstMoveAt: "2026-12-13T18:00:00.000Z",
    closedAt: "2026-12-19T18:00:00.000Z",
    closedBy: "sam",
  }) as unknown as SettleUp;

describe("Settle-ups", () => {
  it("Given settle-ups of a month, then each says who paid whom, when and how many jobs, and what came in is green", () => {
    const items = [settleUp("a", "Mike Reyes", -60450), settleUp("b", "Chris Lane", 12800, 1)];
    const techs = items.map(({ techId, techName }) => ({ techId, name: techName }));
    const [december, ...others] = settleUpMonths(items, techs, ZONE, NOW);

    expect([december?.title, others]).toEqual(["December", []]);
    expect(december?.rows).toEqual([
      {
        id: "a",
        title: "Mike paid you",
        line: "Dec 13 to 19, 5 jobs",
        amount: "$604.50",
        isGain: true,
      },
      {
        id: "b",
        title: "You paid Chris",
        line: "Dec 13 to 19, 1 job",
        amount: "$128.00",
        isGain: false,
      },
    ]);
  });

  it("Given two techs with one first name, or a sum of $0.00, then it still says who", () => {
    const items = [settleUp("a", "Mike Reyes", -100), settleUp("b", "Mike Tan", 0)];
    const techs = items.map(({ techId, techName }) => ({ techId, name: techName }));

    expect(settleUpMonths(items, techs, ZONE, NOW)[0]?.rows.map(({ title }) => title)).toEqual([
      "Mike R. paid you",
      "Mike T., all settled",
    ]);
  });
});

describe("Whose settle-ups", () => {
  it("Given techs, then the buttons say Everyone and their first names, and one is on", () => {
    const techs = [
      { techId: "m", name: "Mike Reyes" },
      { techId: "c", name: "Chris Lane" },
    ];
    expect(settleUpPeople(techs, "c")).toEqual([
      { id: "all", label: "Everyone", on: false },
      { id: "m", label: "Mike", on: false },
      { id: "c", label: "Chris", on: true },
    ]);
  });
});

describe("One settle-up", () => {
  const detail = {
    settleUp: settleUp("a", "Mike Reyes", -60450),
    timeZone: ZONE,
    closedByName: "Sam Hill",
    totals: { jobsClosed: 1, collectedCents: 93000, partsPaidBackCents: 0, techShareCents: 32550 },
    jobs: [{ amountCents: 93000 }, { amountCents: null }],
  } as unknown as SettleUpDetail;
  const owner = { side: "owner" } as const;

  it("Given the owner reads it, then it says who paid, when, who closed it, and the lines end in the amount", () => {
    expect(settleUpPage(detail, NOW, owner)).toEqual({
      title: "Mike paid you",
      subtitle: "Dec 13 to 19, closed by Sam",
      amount: "$604.50",
      lines: [
        { key: "collected", label: "Customers paid", amount: "$930.00" },
        { key: "share", label: "Mike's share", amount: "\u2212$325.50" },
        { key: "parts", label: "Parts Mike bought", amount: "None" },
        { key: "paid", label: "Mike paid you", amount: "$604.50" },
      ],
      jobsTotal: "$930.00",
    });
  });

  it("Given the tech reads it, then it is said from their side", () => {
    const own = settleUpPage(detail, NOW, { side: "tech", businessName: "Bright Home" });
    expect(own.title).toBe("You paid Bright Home");
    expect(own.lines.map(({ label }) => label)).toEqual([
      "Customers paid",
      "Your share",
      "Parts you bought",
      "You paid Bright Home",
    ]);
  });

  it("Given lines that don't add up to the amount, then none has a minus", () => {
    const some = { ...detail, totals: { ...detail.totals, collectedCents: 100000 } };
    const { lines } = settleUpPage(some, NOW, owner);
    expect(lines[1]?.amount).toBe("$325.50");
  });

  it("Given a sum of $0.00 or a deleted person, then the title still says who", () => {
    const of = (techName: string | null, amountCents: number) =>
      settleUpPage(
        { ...detail, settleUp: { ...detail.settleUp, techName, amountCents } },
        NOW,
        owner,
      );
    expect(of("Mike Reyes", 0).title).toBe("Mike, all settled");
    expect(of(null, -100).title).toMatch(/^.+ paid you$/);
  });

  it("Given it was closed by a deleted person, then it still says so; by nobody, then only the days", () => {
    const by = (closedBy: string | null) =>
      settleUpPage(
        { ...detail, closedByName: null, settleUp: { ...detail.settleUp, closedBy } },
        NOW,
        owner,
      ).subtitle;
    expect(by("someone")).toMatch(/^Dec 13 to 19, closed by .+/);
    expect(by(null)).toBe("Dec 13 to 19");
  });

  it("Given a job, then its kind and number stand over its day and how it was paid", () => {
    const job = {
      jobId: "j",
      number: 1043,
      jobType: "Rekey",
      closedAt: "2026-12-18T18:00:00.000Z",
      paymentMethod: "cash",
      amountCents: 16000,
    } as SettleUpDetail["jobs"][number];
    expect(settledJobLook(job, ZONE)).toEqual({
      title: "Rekey #1043",
      line: "Fri, Dec 18, cash",
      amount: "$160.00",
    });
  });
});
