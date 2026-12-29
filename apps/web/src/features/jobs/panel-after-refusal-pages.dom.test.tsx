// Spec: agent-os/specs/2026-12-26-1500-job-panel-refused (B733): a job opened from Calendar or Today whose
// detail is refused. From a customer or a tech: panel-after-refusal-people.dom.test.tsx. The pages with
// their hooks on the app's query client; the API and the signed in person are fakes.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { BoardJob } from "@jovi/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import { board } from "../../../test/board.fake";
import { jobOf, onJob, setUpCalendar, world } from "../../../test/calendar-page.fake";
import { CLOSER, closeAnswers, panel } from "../../../test/close-job.fake";
import {
  api,
  auth,
  dialog,
  freeTechs,
  host,
  inDialog,
  later,
  never,
  ok,
  openFresh,
  press,
  settle,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { CalendarPage } from "../calendar";
import { DashboardPage } from "../dashboard";

vi.mock("../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => {
  const { fakeAuth } = await import("../../../test/jobs-page.fake");
  const { liveJobs } = createFakeLiveJobs("live");
  return { ...fakeAuth, getWebAuth: () => ({ liveJobs }) };
});

const NAME = "Omar Haddad";
const NOT_OPEN = "This job didn't open";
const title = () => words(dialog()?.querySelector("h2"));
const nameButton = () =>
  [...host.querySelectorAll<HTMLElement>("button")].find((one) => words(one).includes(NAME));
let facts: string[];

beforeEach(() => {
  setUpCalendar();
  const omar = jobOf({ status: "arrived" });
  world.jobs = [omar];
  facts = [NAME, "Rekey, 2 locks", `#${omar.row.number}`, "Arrived", "5:15 PM", "Dani Reyes"];
  for (const id of Object.keys(auth.businesses)) auth.businesses[id] = [...CLOSER];
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.getBoard = () =>
    ok(board({ day: "2026-12-22", openNow: [onJob(omar)?.job as BoardJob] }));
  startAppClient();
});
afterEach(tearDown);

const pages: [string, ReactNode][] = [
  ["Calendar", <CalendarPage key="calendar" />],
  ["Today", <DashboardPage key="today" />],
];

describe.each(pages)("a job open from %s", (_name, page) => {
  it.each(REFUSALS)(
    "Given a job open from it, when its detail is refused (%s), then the panel says the same and nothing of the job",
    async (code) => {
      await openFresh(<OnAppClient>{page}</OnAppClient>);
      await press(nameButton());
      const held = facts.filter((text) => panel().includes(text));

      await refuse((answer) => {
        api.answers.getJobDetail = answer;
      }, code);

      expect(held).toEqual(facts);
      expect(seenSince(facts, "panel")).toEqual([]);
      expect(title()).toBe(NOT_OPEN);
      expect(inDialog("Try again")).toBeDefined();
    },
  );

  it.each(REFUSALS)(
    "Given a job pressed there whose row isn't read yet, when its detail is refused (%s), then the panel says the same and doesn't name the customer; Try again reads the job",
    async (code) => {
      const { getJobDetail } = api.answers;
      const { table } = api;
      await openFresh(<OnAppClient>{page}</OnAppClient>);
      api.table = () => never();
      await press(nameButton());
      const held = title();

      await refuse((answer) => {
        api.answers.getJobDetail = answer;
      }, code);
      const refused = { title: title(), seen: seenSince(facts, "panel") };
      api.table = table;
      api.answers.getJobDetail = getJobDetail as () => unknown;
      await press(inDialog("Try again"));

      expect(held).toContain(NAME);
      expect(refused).toEqual({ title: NOT_OPEN, seen: [] });
      expect(title()).toBe(NAME);
    },
  );

  it.each(REFUSALS)(
    "Given a job pressed there, when the read of its row is refused (%s) before its detail came, then the panel doesn't name the customer",
    async (code) => {
      await openFresh(<OnAppClient>{page}</OnAppClient>);
      api.answers.getJobDetail = () => never();
      const row = later();
      api.table = () => row.promise;
      await press(nameButton());
      const held = title();

      row.answer(refusal(code));
      await settle();

      expect(held).toContain(NAME);
      expect(title()).toBe(NOT_OPEN);
      expect(panel()).not.toContain(NAME);
      expect(inDialog("Try again")).toBeDefined();
    },
  );
});
