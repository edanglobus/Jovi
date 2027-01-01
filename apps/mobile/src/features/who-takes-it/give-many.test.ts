// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Choosing several jobs" (B943): who is free for all of them.
import { describe, expect, it } from "vitest";
import { CARLOS, carlos, clash, DANI, freeTechs, JOB, ME, MIKE, mike, NOW, tech } from "./fake-who";
import { freeTitle, giveAll, giveLabel, givenText, jobsLine, manyRows } from "./give-many";

const SECOND = "0193b6a0-7c00-7000-8000-0000000000c9";
const AT_FIVE = "2026-12-22T23:00:00.000Z";
const nina = { id: JOB, title: "Nina Patel", status: "new" } as const;
const eva = { id: SECOND, title: "Eva Lind", status: "accepted" } as const;
const second = (techs: Parameters<typeof freeTechs>[0], start = AT_FIVE) =>
  freeTechs(techs, { jobId: SECOND, start });

describe("who can take all of them", () => {
  it("Given a tech with another job at the time of one, then they are under Busy with that time", () => {
    const busyAtFive = tech(MIKE, "Mike Tan", {
      overlapMinutes: 60,
      clashes: [clash(AT_FIVE, 60)],
    });
    const rows = manyRows([freeTechs([carlos, mike]), second([carlos, busyAtFive])], ME, NOW);

    expect(rows.free.map(({ name }) => name)).toEqual(["Carlos Mendez"]);
    expect(rows.busy).toEqual([
      { id: MIKE, name: "Mike Tan", isBusy: true, line: "At another job at 5:00 PM" },
    ]);
  });

  it("Given the jobs in any order, then the line is about the first one of the day", () => {
    const early = freeTechs([tech(CARLOS, "Carlos", { freeFrom: "2026-12-22T20:15:00.000Z" })]);
    const late = second([tech(CARLOS, "Carlos", { freeFrom: "2026-12-22T22:00:00.000Z" })]);
    expect(manyRows([late, early], ME, NOW).free[0]?.line).toBe("Free from 2:15 PM");
  });

  it("Given jobs on two days, then no line says when they are free", () => {
    const tomorrow = second(
      [tech(CARLOS, "Carlos", { jobsThatDay: 0 })],
      "2026-12-23T23:00:00.000Z",
    );
    const rows = manyRows(
      [freeTechs([tech(CARLOS, "Carlos", { jobsThatDay: 0 })]), tomorrow],
      ME,
      NOW,
    );
    expect(rows.free[0]).not.toHaveProperty("line");
  });

  it("Given a tech with nothing that day, then it says so, and the owner is You, last", () => {
    const people = [tech(ME, "Sam Hill"), tech(CARLOS, "Carlos", { jobsThatDay: 0 })];
    expect(manyRows([freeTechs(people)], ME, NOW).free).toMatchObject([
      { name: "Carlos", line: "No jobs today" },
      { name: "You" },
    ]);
  });

  it("Given a tech off that day, then the line says it", () => {
    const off = tech(DANI, "Dani", { offUntil: "2026-12-23T14:00:00.000Z" } as never);
    expect(manyRows([freeTechs([off])], ME, NOW).busy[0]?.line).toBe("Off that day");
  });
});

describe("the words", () => {
  it("Given one, two and five jobs, then the title over the free techs and the button count them", () => {
    const row = { id: CARLOS, name: "Carlos Mendez", isBusy: false };
    expect([1, 2, 5].map(freeTitle)).toEqual(["Free", "Free for both", "Free for all 5"]);
    expect([1, 2, 5].map((count) => giveLabel(count, row, ME))).toEqual([
      "Give it to Carlos",
      "Give both to Carlos",
      "Give all 5 to Carlos",
    ]);
    expect(giveLabel(2, { ...row, id: ME }, ME)).toBe("Take both");
    expect(giveLabel(2, undefined, ME)).toBe("Pick a tech");
    expect(givenText(2, row, ME)).toBe("Carlos has the 2 jobs");
  });

  it("Given the jobs, then their times are under the title, and the third is a number", () => {
    const reads = [freeTechs([carlos]), second([carlos])];
    expect(jobsLine([nina, eva], reads)).toBe("Nina Patel at 3:00 PM and Eva Lind at 5:00 PM");
    expect(jobsLine([nina, eva, { ...eva, id: "x" }], undefined)).toBe(
      "Nina Patel, Eva Lind and 1 more",
    );
  });
});

describe("giving them", () => {
  it("Given one with a tech already and one that is refused, then each has its own call and the refused one comes back", async () => {
    const calls: { path: string; input: unknown }[] = [];
    const call = (async (endpoint: { path: string }, input: unknown) => {
      calls.push({ path: endpoint.path, input });
      return calls.length === 1 ? { ok: true, value: {} } : { ok: false, error: {} };
    }) as never;
    const failed = await giveAll(call, "b1", [nina, eva], { id: DANI, name: "Dani", isBusy: true });

    expect(failed).toEqual([eva]);
    expect(calls.map(({ input }) => input)).toEqual([
      { params: { jobId: JOB }, body: { businessId: "b1", techId: DANI, allowOverlap: true } },
      { params: { jobId: SECOND }, body: { businessId: "b1", techId: DANI, allowOverlap: true } },
    ]);
    expect(calls[0]?.path).not.toBe(calls[1]?.path);
  });
});
