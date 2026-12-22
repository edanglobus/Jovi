// B458 acceptance, "Naming the best": the marks in the techs table.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { describe, expect, it } from "vitest";
import { bestMarks } from "./best-marks";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a4";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";

const dani = {
  techId: DANI as string | null,
  jobsDone: 10,
  averageCents: 20000 as number | null,
  jobsCanceled: 1,
  keptCents: 120000,
};
const carlos = { ...dani, techId: CARLOS, averageCents: 30000, jobsCanceled: 2, keptCents: 90000 };

describe("bestMarks", () => {
  it("given two techs with the same most jobs, then both are marked best in that column", () => {
    const ann = { ...dani, techId: ANN, jobsDone: 4, jobsCanceled: 3, keptCents: 1000 };

    const marks = bestMarks([dani, carlos, ann]);

    expect(marks).toEqual([["jobs", "canceled", "kept"], ["jobs", "average"], []]);
  });

  it("given all techs with the same number canceled, then none is marked in that column", () => {
    const marks = bestMarks([dani, { ...carlos, jobsCanceled: 1 }]);

    expect(marks.flat()).not.toContain("canceled");
    expect(marks[0]).toContain("kept");
  });

  it("given one tech with jobs, then no column is marked", () => {
    const marks = bestMarks([dani, { ...carlos, jobsDone: 0, averageCents: null, keptCents: 0 }]);

    expect(marks).toEqual([[], []]);
  });

  it("given a tech with 2 jobs, then they are never marked", () => {
    const ann = { ...dani, techId: ANN, jobsDone: 2, averageCents: 90000, jobsCanceled: 0 };

    const marks = bestMarks([dani, carlos, ann]);

    expect(marks[2]).toEqual([]);
    expect(marks[1]).toContain("average");
  });

  it("given jobs closed with no tech, then that row is never marked", () => {
    const noTech = { ...dani, techId: null, jobsDone: 50, averageCents: 90000, keptCents: 900000 };

    const marks = bestMarks([dani, carlos, noTech]);

    expect(marks[2]).toEqual([]);
    expect(marks[0]).toContain("kept");
  });

  it("given a tech with 2 jobs kept the most, then no one is marked as keeping the most", () => {
    const ann = { ...dani, techId: ANN, jobsDone: 2, keptCents: 900000 };

    const marks = bestMarks([ann, dani, carlos]);

    expect(marks.flat()).not.toContain("kept");
    expect(marks[1]).toContain("canceled");
  });

  it("given no tech who kept more than 0, then no one is marked as keeping the most", () => {
    const marks = bestMarks([
      { ...dani, keptCents: 0 },
      { ...carlos, keptCents: -600 },
    ]);

    expect(marks.flat()).not.toContain("kept");
    expect(marks[0]).toContain("canceled");
  });
});
