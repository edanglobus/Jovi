// Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (Today, B623): a job opens, changes and closes
// beside Today. The whole page with its hooks; the API and the signed in person are fakes.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { BoardJob, TodayItem } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { board } from "../../../test/board.fake";
import { onJob, setUpCalendar, world } from "../../../test/calendar-page.fake";
import { CLOSER, closeAnswers, fill, pick, startClose } from "../../../test/close-job.fake";
import {
  api,
  assignTo,
  auth,
  dialog,
  freeTechs,
  host,
  inDialog,
  ok,
  openFresh,
  PANEL,
  press,
  sentTo,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { DashboardPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => {
  const { fakeAuth } = await import("../../../test/jobs-page.fake");
  const { liveJobs } = createFakeLiveJobs("live");
  return { ...fakeAuth, getWebAuth: () => ({ liveJobs }) };
});

type Day = ReturnType<typeof setUpCalendar>;
let day: Day;
let needsYou: TodayItem[] = [];
let comingUp: { jobs: BoardJob[]; count: number };

const boardJob = (one: Day["omar"]) => onJob(one)?.job as BoardJob;
const can = (actions: readonly string[]) => {
  for (const id of Object.keys(auth.businesses)) auth.businesses[id] = [...actions];
};

beforeEach(() => {
  day = setUpCalendar();
  needsYou = [];
  comingUp = { jobs: [], count: 0 };
  can(CLOSER);
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.getBoard = () =>
    ok(
      board({
        day: "2026-12-22",
        openNow: [boardJob(day.omar)],
        needsYou,
        needsYouCount: needsYou.length,
        comingUp,
      }),
    );
});
afterEach(() => {
  vi.restoreAllMocks();
  tearDown();
});

const rowOf = (text: string) =>
  [...host.querySelectorAll("li")].find((one) => words(one).includes(text));
const inRow = (text: string, name: string) =>
  [...(rowOf(text)?.querySelectorAll<HTMLElement>("button, a") ?? [])].find(
    (one) => words(one) === name,
  );
const openRow = (text: string) => press(rowOf(text)?.querySelector("button"));

/** The job changes in the API. */
const change = (one: Day["omar"], parts: Partial<Day["omar"]["row"]>) => {
  const next = { ...one, row: { ...one.row, ...parts } };
  world.jobs = world.jobs.map((held) => (held.row.id === one.row.id ? next : held));
  return next;
};
const notClosed = (one: Day["omar"], jobs = 1): TodayItem => ({
  reason: "not_closed",
  job: { ...boardJob(one), status: "arrived" },
  jobs,
  sinceDay: "2026-12-21",
  techName: "Dani",
});

describe("a job opened from Today", () => {
  it("Given a row of the schedule, when it is pressed, then the job opens beside Today with its buttons", async () => {
    await openFresh(<DashboardPage />);

    await openRow("Omar Haddad");

    expect(words(dialog())).toContain("Omar Haddad");
    expect(words(dialog())).toMatch(/Edit.*Close the job|Close the job.*Edit/);
    expect(rowOf("Omar Haddad")).toBeDefined();
  });

  it("Given a job past its time or arrived that is not closed, then its row has Close job; one still ahead, done or without the right has not", async () => {
    change(day.omar, { status: "arrived" });
    await openFresh(<DashboardPage />);
    const arrived = inRow("Omar Haddad", "Close job");
    const done = inRow("James Carter", "Close job");
    change(day.omar, { status: "accepted" });
    await openFresh(<DashboardPage />);
    const ahead = inRow("Omar Haddad", "Close job");
    change(day.omar, { status: "accepted", start: "2026-12-22T19:00:00.000Z" });
    await openFresh(<DashboardPage />);
    const past = inRow("Omar Haddad", "Close job");
    can(CLOSER.filter((one) => one !== "job.close"));
    await openFresh(<DashboardPage />);

    expect(arrived?.getAttribute("aria-label")).toBe("Close job: Omar Haddad");
    expect(past).toBeDefined();
    expect([done, ahead, inRow("Omar Haddad", "Close job")]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("Given Close job on a row, when it is pressed, filled in and sent, then the job closes and Today reads again", async () => {
    change(day.omar, { status: "arrived" });
    await openFresh(<DashboardPage />);

    await press(inRow("Omar Haddad", "Close job"));
    const form = words(dialog());
    await fill("Price", "130");
    await pick("Cash");
    const before = sentTo("getBoard").length;
    await press(
      [...(dialog()?.querySelectorAll("button") ?? [])].find((one) =>
        words(one).startsWith("Close job"),
      ),
    );

    expect(form).toContain("Price");
    expect(sentTo("closeJob").map(({ input }) => input.params?.jobId)).toEqual([day.omar.row.id]);
    expect(sentTo("getBoard").length).toBeGreaterThan(before);
  });

  it("Given Close job was left with Back, then the job itself shows and opening it again does not start a close", async () => {
    change(day.omar, { status: "arrived" });
    await openFresh(<DashboardPage />);
    await press(inRow("Omar Haddad", "Close job"));
    await press(inDialog("Cancel"));
    const back = words(dialog());
    await press(inDialog("Close"));

    await openRow("Omar Haddad");

    expect(back).not.toContain("Price");
    expect(words(dialog())).not.toContain("Price");
    await startClose();
    expect(words(dialog())).toContain("Price");
  });

  it("Given Edit job is open, when Close job is pressed on the same row, then Edit stays and no close waits behind it", async () => {
    change(day.omar, { status: "arrived" });
    await openFresh(<DashboardPage />);
    await openRow("Omar Haddad");
    await press(inDialog("Edit job"));

    await press(inRow("Omar Haddad", "Close job"));
    const during = words(dialog());
    await press(inDialog("Cancel"));

    expect(during).toContain("Edit job");
    expect(words(dialog())).not.toContain("Price");
  });

  it("Given a job of Needs you, when its title is pressed, then the job opens; a question has only its button", async () => {
    needsYou = [
      { reason: "no_tech", job: boardJob(day.kevin) },
      {
        reason: "question",
        job: boardJob(day.james),
        techName: "Mike",
        askedAt: "2026-12-22T18:00:00.000Z",
      },
    ];
    await openFresh(<DashboardPage />);

    await openRow("Kevin Brooks");

    expect(words(dialog())).toContain("Kevin Brooks");
    expect(rowOf("Mike has a question")?.querySelector("p button")).toBeNull();
  });

  it("Given jobs left open from an earlier day, then Close job opens the oldest one, which the day's schedule does not have; See all goes to Jobs when there are more", async () => {
    const old = change(day.omar, { status: "arrived", start: "2026-12-21T20:00:00.000Z" });
    needsYou = [notClosed(old, 3)];
    await openFresh(<DashboardPage />);
    const all = inRow("3 jobs not closed", "See all")?.getAttribute("href");

    await press(inRow("3 jobs not closed", "Close job"));

    expect(all).toBe("/jobs");
    expect(words(dialog())).toContain("Omar Haddad");
    expect(words(dialog())).toContain("Price");
    needsYou = [notClosed(old)];
    await openFresh(<DashboardPage />);
    expect(inRow("1 job not closed", "See all")).toBeUndefined();
  });

  it("Given a job is open, when Assign is pressed, then its drawer takes the place, and the other way around", async () => {
    needsYou = [{ reason: "no_tech", job: boardJob(day.kevin) }];
    await openFresh(<DashboardPage />);
    await openRow("Omar Haddad");

    await press(inRow("Kevin Brooks", "Assign"));
    const assign = words(dialog());
    const one = document.querySelectorAll(PANEL).length;
    await openRow("Omar Haddad");

    expect(assign).toContain("Assign to");
    expect(one).toBe(1);
    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
    expect(words(dialog())).toContain("Omar Haddad");
  });

  it("Given a tech is assigned in the job's panel, then Today reads again", async () => {
    api.answers.assignJob = () => {
      change(day.kevin, { status: "accepted", techId: day.omar.row.techId, techName: "Dani" });
      return ok({ job: {}, techNotified: true });
    };
    await openFresh(<DashboardPage />);
    await openRow("Kevin Brooks");
    const before = sentTo("getBoard").length;

    await press(assignTo("Dani"));

    expect(sentTo("assignJob")).toHaveLength(1);
    expect(sentTo("getBoard").length).toBeGreaterThan(before);
  });
});

// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B763).
describe("Coming up", () => {
  const ahead = (one: Day["omar"], scheduledAt: string): BoardJob => ({
    ...boardJob(one),
    status: "accepted",
    scheduledAt,
    techId: "0193b6a0-7c00-7000-8000-0000000000e1",
    techName: "Dani",
  });
  const card = () =>
    [...host.querySelectorAll("section")].find((one) => words(one).startsWith("Coming up"));

  it("Given jobs after today, then Coming up shows under the schedule with the day, the time and the tech, and how many more; given none, no card", async () => {
    await openFresh(<DashboardPage />);
    const none = card();
    comingUp = {
      jobs: [
        ahead(day.kevin, "2026-12-23T19:30:00.000Z"),
        ahead(day.james, "2026-12-29T19:30:00.000Z"),
      ],
      count: 5,
    };
    await openFresh(<DashboardPage />);

    expect(none).toBeUndefined();
    expect(words(card())).toContain("3 more");
    expect(words(card())).toContain("Kevin Brooks");
    expect(words(card())).toContain("Tomorrow · 1:30 PM · Dani");
    expect(words(card())).toContain("Tue, Dec 29 · 1:30 PM · Dani");
    const cards = [...host.querySelectorAll("section")].map((one) => words(one));
    expect(cards.findIndex((one) => one.startsWith("Coming up"))).toBeGreaterThan(
      cards.findIndex((one) => one.startsWith("Today's schedule")),
    );
  });

  it("Given a row of Coming up, when it is pressed, then the job opens beside Today", async () => {
    comingUp = { jobs: [ahead(day.kevin, "2026-12-23T19:30:00.000Z")], count: 1 };
    await openFresh(<DashboardPage />);

    await press(card()?.querySelector("li button") as HTMLElement);

    expect(words(dialog())).toContain("Kevin Brooks");
  });
});
