// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Choosing several jobs" (B943): who is free for all of them.
import { describe, expect, it } from "vitest";
import { CARLOS, carlos, clash, DANI, freeTechs, JOB, ME, MIKE, mike, NOW, tech } from "./fake-who";
import {
  freeTitle,
  giveAll,
  giveLabel,
  givenText,
  jobsLine,
  manyRows,
  notGivenText,
} from "./give-many";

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

  it("Given two jobs at the same time, then nobody is free for both, and the line says why", () => {
    const rows = manyRows(
      [freeTechs([carlos, mike]), second([carlos, mike], "2026-12-22T21:30:00.000Z")],
      ME,
      NOW,
    );
    expect(rows.free).toEqual([]);
    expect(rows.busy.map(({ line }) => line)).toEqual([
      "Two of these are at the same time",
      "Two of these are at the same time",
    ]);
  });

  it("Given jobs today and tomorrow, then each time has its day", () => {
    const tomorrow = "2026-12-23T23:00:00.000Z";
    const busy = tech(MIKE, "Mike Tan", { overlapMinutes: 60, clashes: [clash(tomorrow, 60)] });
    const reads = [freeTechs([mike]), second([busy], tomorrow)];
    expect(jobsLine([nina, eva], reads, NOW)).toBe(
      "Nina Patel at 3:00 PM, Today and Eva Lind at 5:00 PM, Tomorrow",
    );
    expect(manyRows(reads, ME, NOW).busy[0]?.line).toBe("At another job at 5:00 PM, Tomorrow");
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
    expect(jobsLine([nina, eva], reads, NOW)).toBe("Nina Patel at 3:00 PM and Eva Lind at 5:00 PM");
    expect(jobsLine([nina, eva, { ...eva, id: "x" }], undefined, NOW)).toBe(
      "Nina Patel, Eva Lind and 1 more",
    );
  });
});

describe("giving them", () => {
  const to = { id: DANI, name: "Dani", isBusy: false };
  /** What the API has now for each job, and its answer to a give. */
  const over = (
    now: Record<string, { status: string; techId?: string }>,
    refusals: object = {},
  ) => {
    const calls: { id: string; input: { params: { jobId: string }; body?: unknown } }[] = [];
    const call = (async (
      endpoint: { id: string },
      input: { params: { jobId: string }; body?: unknown },
    ) => {
      calls.push({ id: endpoint.id, input });
      const { jobId } = input.params;
      if (endpoint.id === "getJobDetail") {
        const job = now[jobId];
        return job
          ? { ok: true, value: { job: { techId: null, ...job } } }
          : { ok: false, error: { code: "not_found" } };
      }
      const code = (refusals as Record<string, string>)[jobId];
      return code ? { ok: false, error: { code } } : { ok: true, value: {} };
    }) as never;
    return { call, gives: () => calls.filter(({ id }) => id !== "getJobDetail") };
  };

  it("Given one with a tech already, by what the API has now, then it is taken back and the other is assigned", async () => {
    // Nina's was "new" on the list, and a tech took it since.
    const api = over({ [JOB]: { status: "accepted", techId: MIKE }, [SECOND]: { status: "new" } });
    const answer = await giveAll(api.call, "b1", [nina, eva], { ...to, isBusy: true });

    expect(answer.given).toEqual([nina, eva]);
    expect(notGivenText(answer)).toBeNull();
    const body = { businessId: "b1", techId: DANI, allowOverlap: true };
    expect(api.gives()).toEqual([
      { id: "takeBackJob", input: { params: { jobId: JOB }, body } },
      { id: "assignJob", input: { params: { jobId: SECOND }, body } },
    ]);
  });

  it("Given a tech who set off since the list was read, then the job is not taken from them, and it says so", async () => {
    const api = over({
      [JOB]: { status: "on_the_way", techId: MIKE },
      [SECOND]: { status: "done" },
    });
    const answer = await giveAll(api.call, "b1", [nina, eva], to);

    expect(api.gives()).toEqual([]);
    expect(notGivenText(answer)).toBe(
      "Started, so not moved: Nina Patel. Closed or canceled already: Eva Lind.",
    );
  });

  it("Given the tech has it already, then nothing is sent; given they are busy by now, then it says that", async () => {
    const api = over(
      { [JOB]: { status: "accepted", techId: DANI }, [SECOND]: { status: "new" } },
      { [SECOND]: "tech_busy" },
    );
    const answer = await giveAll(api.call, "b1", [nina, eva], to);

    expect(answer.given).toEqual([nina]);
    expect(api.gives()).toHaveLength(1);
    expect(notGivenText(answer)).toBe("Busy at that time: Eva Lind.");
  });
});
