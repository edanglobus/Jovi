// B464 acceptance, the rule lines. Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
import { describe, expect, it } from "vitest";
import { comeBackRows, jobTypesTitle, rateOf, shareTitle, techsTitle } from "./came-back";

const jobs = (cameBack: number, all: number) => ({ cameBack, new: all - cameBack });
const row = (id: string, cameBack: number, firstJobs: number, name = id) => ({
  id,
  name,
  firstJobs,
  cameBack,
});

describe("new and returning title", () => {
  it("given 20 of 87 jobs from past customers and 24 of 106 the month before, then the title says 2299 basis points and `same`", () => {
    const title = shareTitle(jobs(20, 87), jobs(24, 106));

    expect(title).toEqual({ kind: "share", shareBasisPoints: 2299, against: "same" });
  });

  it("given a higher or lower whole percent than the month before, then the title says `more` or `fewer`", () => {
    const titles = [shareTitle(jobs(3, 10), jobs(2, 10)), shareTitle(jobs(1, 10), jobs(2, 10))];

    expect(titles).toMatchObject([{ against: "more" }, { against: "fewer" }]);
  });

  it("given 2 done jobs, then the title says `not_enough_jobs`; with none, `no_jobs`", () => {
    const titles = [shareTitle(jobs(1, 2), null), shareTitle(jobs(0, 0), null)];

    expect(titles).toEqual([{ kind: "not_enough_jobs" }, { kind: "no_jobs" }]);
  });

  it("given a month before with under 3 done jobs, then `against` is null", () => {
    const title = shareTitle(jobs(1, 4), jobs(1, 2));

    expect(title).toEqual({ kind: "share", shareBasisPoints: 2500, against: null });
  });
});

describe("come back rate", () => {
  it("given 43 of 193 first jobs, then the rate is 2228 basis points; with no first job it is null", () => {
    const rates = [rateOf(43, 193), rateOf(0, 0)];

    expect(rates).toEqual([2228, null]);
  });

  it("given two rows with the same rate, then the one with more first jobs comes first", () => {
    const rows = comeBackRows([row("a", 1, 4), row("b", 2, 8), row("c", 3, 4)]);

    expect(rows.map((one) => [one.id, one.rateBasisPoints])).toEqual([
      ["c", 7500],
      ["b", 2500],
      ["a", 2500],
    ]);
  });

  it("given a smart lock install at 7 of 20 and a rekey at 15 of 48, then the title names the smart lock install with 3500", () => {
    const title = jobTypesTitle(comeBackRows([row("rekey", 15, 48), row("smart", 7, 20)]));

    expect(title).toEqual({ kind: "comes_back_most", jobTypeId: "smart", rateBasisPoints: 3500 });
  });

  it("given the highest rate has under 3 first jobs, then it shows and the best with 3 or more is named", () => {
    const rows = comeBackRows([row("rekey", 1, 4), row("safe", 2, 2)]);

    expect(rows[0]?.id).toBe("safe");
    expect(jobTypesTitle(rows)).toMatchObject({ jobTypeId: "rekey" });
  });

  it("given rows with first jobs but none with 3, then the title says `not_enough_jobs`; with no row, `no_jobs`", () => {
    const titles = [jobTypesTitle(comeBackRows([row("a", 1, 2)])), jobTypesTitle([])];

    expect(titles).toEqual([{ kind: "not_enough_jobs" }, { kind: "no_jobs" }]);
  });

  it("given nobody came back, then both titles are null", () => {
    const rows = comeBackRows([row("a", 0, 5), row("b", 0, 4)]);

    expect([jobTypesTitle(rows), techsTitle(rows)]).toEqual([null, null]);
  });

  it("given first jobs closed with no tech only, then the tech title is null when nobody came back and `not_enough_jobs` when someone did", () => {
    const noTech = { id: null, name: null, firstJobs: 5 };

    const titles = [0, 2].map((cameBack) => techsTitle(comeBackRows([{ ...noTech, cameBack }])));

    expect(titles).toEqual([null, { kind: "not_enough_jobs" }]);
  });

  it("given one tech with first jobs, then the title says `one_tech`", () => {
    const title = techsTitle(comeBackRows([row("dani", 1, 5)]));

    expect(title).toEqual({ kind: "one_tech", techId: "dani" });
  });

  it("given first jobs closed with no tech, then that row is last and never named", () => {
    const noTech = { id: null, name: null, firstJobs: 10, cameBack: 9 };

    const rows = comeBackRows([noTech, row("ann", 1, 5), row("dani", 2, 5)]);

    expect(rows.at(-1)?.id).toBeNull();
    expect(techsTitle(rows)).toEqual({ kind: "comes_back_most", techId: "dani" });
  });
});
