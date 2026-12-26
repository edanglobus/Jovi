// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Tech share is money".
import { exampleSplit } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, router } from "../../../testing/fake-react";
import {
  A,
  asked,
  bodies,
  member,
  NOW,
  OFFLINE,
  ownerMember,
  reset,
  SERVER_ERROR,
  world,
} from "./fake-business";
import { useBusiness } from "./hooks/use-business";
import { useBusinessEdit } from "./hooks/use-edit";

vi.mock("react", async () => (await import("../../../testing/fake-react")).react);
vi.mock("@tanstack/react-query", async (real) =>
  (await import("../../../testing/fake-react")).reactQuery(await real()),
);
vi.mock("expo-router", async () => (await import("../../../testing/fake-react")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-business")).crypto);
vi.mock("../auth", async () => (await import("./fake-business")).auth);
vi.mock("../shell", async () => (await import("./fake-business")).shell);
// Team's read comes through the team door, which also exports screens: only its plain parts here.
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/team")),
  ...(await vi.importActual<object>("../team/hooks/use-team")),
}));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  router.back.mockClear();
  reset();
});
afterEach(() => {
  vi.useRealTimers();
});

interface ShareView {
  values: { percent: string };
  errors: Record<string, string>;
  intro: string;
  note: string;
  example: {
    title: string;
    bar: { key: string }[];
    lines: { label: string; amount: string }[];
  } | null;
}

async function open() {
  const screen = await mount(() => useBusinessEdit(A, "share"));
  const ready = () => {
    const { view } = screen.current;
    if (view.kind !== "ready") throw new Error(`the page is ${view.kind}`);
    return view as unknown as ShareView;
  };
  return {
    ...screen,
    /** The last render, not the one at open. */
    get current() {
      return screen.current;
    },
    ready,
    percent: () => ready().values.percent,
    async type(percent: string) {
      screen.current.set({ percent } as never);
      await screen.settle();
    },
    async step(by: 1 | -1) {
      screen.current.step(by);
      await screen.settle();
    },
    async save() {
      void screen.current.save();
      await screen.settle();
    },
    amounts: () => ready().example?.lines.map((line) => line.amount),
    bar: () =>
      ready()
        .example?.bar.map((part) => part.key)
        .sort(),
  };
}
const carlos = (percent = 40) => member("Carlos", { techPercent: percent });

describe("Tech share", () => {
  it("Given a default of 35%, when the page opens, then it shows 35%, and + gives 40%; given 37%, then + gives 42%; given 98%, then 100%; given 3% and −, then 0%", async () => {
    const page = await open();
    const opened = page.percent();
    await page.step(1);
    const up = page.percent();

    const after: string[] = [];
    for (const [from, by] of [
      ["37", 1],
      ["98", 1],
      ["3", -1],
    ] as const) {
      await page.type(from);
      await page.step(by);
      after.push(page.percent());
    }

    expect(opened).toBe("35");
    expect(up).toBe("40");
    expect(after).toEqual(["42", "100", "0"]);
  });

  it('Given 45%, then the example says parts $40, "Your tech, 45% of $260" $117 and "You keep" $143, the same as `exampleSplit`', async () => {
    const page = await open();

    await page.type("45");

    const { example } = page.ready();
    expect(example?.title).toBe("A $300 job with $40 in parts");
    expect(example?.lines.map((line) => [line.label, line.amount])).toEqual([
      ["Parts, back to whoever paid", "$40"],
      ["Your tech, 45% of $260", "$117"],
      ["You keep", "$143"],
    ]);
    const { techShare, businessKeeps } = exampleSplit(45);
    expect([techShare, businessKeeps]).toEqual([11700, 14300]);
    expect(page.bar()).toEqual(["business", "parts", "tech"]);
  });

  it("Given 33%, then $85.80 and $174.20; given 0% or 100%, then the bar has no part for the one who gets $0", async () => {
    const page = await open();
    await page.type("33");
    const third = page.amounts();
    await page.type("0");
    const none = page.bar();

    await page.type("100");

    expect(third).toEqual(["$40", "$85.80", "$174.20"]);
    expect(none).toEqual(["business", "parts"]);
    expect(page.bar()).toEqual(["parts", "tech"]);
  });

  it('Given blank, "37.5", "-1" or "101" is typed, then the line asks for a whole number from 0 to 100, no example shows and Save sends nothing', async () => {
    const page = await open();

    for (const typed of ["", "37.5", "-1", "101"]) {
      await page.type(typed);
      await page.save();

      expect(page.ready().errors.percent).toBe("Type a whole number from 0 to 100.");
      expect(page.ready().example).toBeNull();
    }

    expect(asked("setBusinessSplit")).toEqual([]);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Given Carlos with his own 40%, then the page says he has a set share, 40%, and keeps it; given two or more, then all are named with their percent", async () => {
    world.data.members = [ownerMember(), member("Dani"), carlos()];
    const one = (await open()).ready();
    reset();
    world.data.members = [
      ownerMember(),
      member("Dani"),
      carlos(),
      member("Mike", { techPercent: 30 }),
    ];

    const two = (await open()).ready();

    expect(one.intro).toContain("Of each job, after parts.");
    expect(one.intro).toContain("Carlos has a set share, 40%");
    expect(one.note).toContain("Carlos has a set share and stays on 40%.");
    expect(two.intro).toContain("2 techs have a set share");
    expect(two.note).toContain("These techs have a set share and keep it: Carlos 40%, Mike 30%.");
  });

  it("Given a tech with their own share equal to the default, then they are named too; given a turned off tech or an owner, then not", async () => {
    world.data.members = [
      ownerMember({ techPercent: 50 }),
      member("Dani"),
      carlos(35),
      member("Old Tom", { active: false, techPercent: 20 }),
    ];

    const view = (await open()).ready();

    expect(view.intro).toContain("Carlos has a set share, 35%");
    expect(`${view.intro} ${view.note}`).not.toMatch(/Marcus|Old Tom|50%|20%/);
  });

  // Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710)
  it('Given every tech has a set share and Olive, an owner who takes jobs, is on the default, then it says new invites only, never "jobs the owner does"', async () => {
    world.data.members = [ownerMember({ takesJobs: false }), carlos()];
    const ownerTakesNone = (await open()).ready().note;
    reset();
    world.data.members = [ownerMember({ name: "Olive" }), carlos()];

    const ownerTakesJobs = (await open()).ready().note;

    for (const note of [ownerTakesNone, ownerTakesJobs]) {
      expect(note).toContain("this counts for new invites only.");
      expect(note).not.toContain("jobs the owner does");
      expect(note).not.toContain("jobs closed from now on");
    }
  });

  it('Given the Tech share page, then it says "When an owner does the job, there is no split.", also when the team can\'t be read', async () => {
    const words = ({ intro, note }: ShareView) => `${intro} ${note}`;
    const read = words((await open()).ready());
    reset();
    world.answers.listMembers = SERVER_ERROR;
    const page = await open();
    await page.settle(5000);

    const notRead = words(page.ready());

    expect(read).toContain("When an owner does the job, there is no split.");
    expect(notRead).toContain("When an owner does the job, there is no split.");
  });

  it("Given the page, then it says it counts from now on, closed jobs don't change, and jobs and job types with their own share keep it", async () => {
    world.data.members = [ownerMember(), member("Dani")];

    const { note } = (await open()).ready();

    expect(note).toContain("Counts for jobs closed from now on.");
    expect(note).toContain("Closed jobs don't change.");
    expect(note).toContain("Jobs and job types with their own share keep it.");
  });

  it("Given the team can't be read, then the page says techs with a set share keep it, and never that there are none", async () => {
    world.answers.listMembers = SERVER_ERROR;
    const page = await open();
    await page.settle(5000);

    const { intro, note, example } = page.ready();

    expect(note).toContain("Techs with a set share keep it.");
    expect(`${intro} ${note}`).not.toMatch(
      /no one|no techs|nobody|has a set share|have a set share/i,
    );
    expect(example).not.toBeNull();
  });

  it("Given 45%, when Save is pressed, then one `setBusinessSplit` with 45 is sent, no `setMemberPercent`, and the row says 45%", async () => {
    const screen = await mount(() => ({ page: useBusiness(A), edit: useBusinessEdit(A, "share") }));
    screen.current.edit.set({ percent: "45" } as never);
    await screen.settle();

    void screen.current.edit.save();
    await screen.settle();

    expect(bodies("setBusinessSplit")).toEqual([{ defaultTechPercent: 45 }]);
    expect(asked("setMemberPercent")).toEqual([]);
    const { view } = screen.current.page;
    const rows = view.kind === "ready" ? view.parts.flatMap((part) => part.rows) : [];
    expect(rows.find((one) => one.label === "Tech share")?.value).toBe("45%");
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("Given a save of 45% with no clear answer, when 35% is typed again and Save is pressed, then 35 is sent", async () => {
    for (const answer of [OFFLINE, SERVER_ERROR]) {
      reset();
      world.answers.setBusinessSplit = answer;
      const page = await open();
      await page.type("45");
      await page.save();
      delete world.answers.setBusinessSplit;

      await page.type("35");
      await page.save();

      expect(bodies("setBusinessSplit")).toEqual([
        { defaultTechPercent: 45 },
        { defaultTechPercent: 35 },
      ]);
    }
  });
});
