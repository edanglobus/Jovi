// B463 acceptance, the rules with no database: ages, sums and titles.
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
import { describe, expect, it } from "vitest";
import { moneyToActOn } from "./money-to-act-on";

type Days = Parameters<typeof moneyToActOn>[0]["unpaidDays"];
type Estimates = Parameters<typeof moneyToActOn>[0]["estimates"];

const sent = (days: number, totalCents: number, invoices = 1) => ({ days, invoices, totalCents });
const answered = (result: Estimates[number]["result"], count: number, totalCents = 100) =>
  Array.from({ length: count }, () => ({ result, totalCents }));
const of = (unpaidDays: Days = [], estimates: Estimates = []) =>
  moneyToActOn({ timeZone: "America/New_York", unpaidDays, estimates });

describe("money to act on: unpaid", () => {
  it("given unpaid invoices, then up to 7, 8 to 30 and over 30 days add up to the unpaid total, to the cent", () => {
    const { unpaid } = of([sent(0, 10_001), sent(3, 2, 2), sent(20, 39_533), sent(90, 41_999)]);

    expect(unpaid).toEqual({
      title: { kind: "waiting", totalCents: 91_535, olderCents: 41_999 },
      invoices: 5,
      totalCents: 91_535,
      ages: [
        { age: "week", invoices: 3, totalCents: 10_003 },
        { age: "month", invoices: 1, totalCents: 39_533 },
        { age: "older", invoices: 1, totalCents: 41_999 },
      ],
    });
  });

  it("given invoices sent 7, 8, 30 and 31 days ago, then they are in up to 7, 8 to 30, 8 to 30 and over 30", () => {
    const { unpaid } = of([sent(7, 1), sent(8, 10), sent(30, 100), sent(31, 1000)]);

    expect(unpaid.ages.map((one) => one.totalCents)).toEqual([1, 110, 1000]);
  });

  it("given nothing is unpaid, then every age has 0 and the title is `nothing_unpaid`", () => {
    const { unpaid } = of();

    expect(unpaid).toEqual({
      title: { kind: "nothing_unpaid" },
      invoices: 0,
      totalCents: 0,
      ages: ["week", "month", "older"].map((age) => ({ age, invoices: 0, totalCents: 0 })),
    });
  });

  it("given money unpaid but none over 30 days, then the title has `olderCents` 0", () => {
    const { unpaid } = of([sent(30, 82_000)]);

    expect(unpaid.title).toEqual({ kind: "waiting", totalCents: 82_000, olderCents: 0 });
  });
});

describe("money to act on: estimates", () => {
  it("given the last 10 sent estimates, then approved, waiting and declined add up to 10; with fewer, to all of them", () => {
    const ten = of(
      [],
      [
        ...answered("became_job", 6, 1000),
        ...answered("waiting", 2, 500),
        ...answered("declined", 2, 7),
      ],
    ).estimates;
    const three = of([], [...answered("declined", 2), ...answered("became_job", 1)]).estimates;

    expect(ten).toEqual({
      title: { kind: "became_jobs", becameJobs: 6, counted: 10 },
      results: [
        { result: "became_job", estimates: 6, totalCents: 6000 },
        { result: "waiting", estimates: 2, totalCents: 1000 },
        { result: "declined", estimates: 2, totalCents: 14 },
      ],
    });
    expect(three.title).toEqual({ kind: "became_jobs", becameJobs: 1, counted: 3 });
    expect(three.results.map((one) => one.estimates)).toEqual([1, 0, 2]);
  });

  it("given no sent estimate, then every result has 0 and the title is `no_estimates`", () => {
    const { estimates } = of();

    expect(estimates).toEqual({
      title: { kind: "no_estimates" },
      results: ["became_job", "waiting", "declined"].map((result) => ({
        result,
        estimates: 0,
        totalCents: 0,
      })),
    });
  });
});
