// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer (B700): a close that worked while Calendar or
// Today, where the job was opened, was refused. The pages with their hooks on the app's query client; the API
// and the signed in person are fakes. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { BoardJob } from "@jovi/shared";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import { board } from "../../../test/board.fake";
import { jobOf, onJob, setUpCalendar, world } from "../../../test/calendar-page.fake";
import {
  CLOSER,
  closeAnswers,
  closeButton,
  closed,
  pick,
  startClose,
} from "../../../test/close-job.fake";
import {
  api,
  auth,
  button,
  dialog,
  freeTechs,
  host,
  later,
  ok,
  openFresh,
  press,
  settle,
  tearDown,
  wait,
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

type Input = Parameters<typeof closed>[0];
const SAID = "Job closed";
const NAME = "Omar Haddad";
const onPage = () => [...host.querySelectorAll(".banner-title")].map(words);
const nameButton = () =>
  [...host.querySelectorAll<HTMLElement>("button")].find((one) => words(one).includes(NAME));

beforeEach(() => {
  setUpCalendar();
  const omar = jobOf({ status: "arrived" });
  world.jobs = [omar];
  for (const id of Object.keys(auth.businesses)) auth.businesses[id] = [...CLOSER];
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.getBoard = () =>
    ok(board({ day: "2026-12-22", openNow: [onJob(omar)?.job as BoardJob] }));
  startAppClient();
});
afterEach(tearDown);

const pages: [string, ReactNode, string, string][] = [
  ["Calendar", <CalendarPage key="calendar" />, "getCalendar", "Couldn't load the calendar"],
  ["Today", <DashboardPage key="today" />, "getBoard", "Today couldn't load"],
];

describe.each(pages)("A close from %s", (_name, page, read, error) => {
  it.each(REFUSALS)(
    'Given a close on its way and the page is refused (%s), when the close works, then the page says "Job closed" with no customer, and Close takes the line away',
    async (code) => {
      await openFresh(<OnAppClient>{page}</OnAppClient>);
      await press(nameButton());
      await startClose();
      await pick("Cash");
      await wait(400);
      const held = later();
      let sent: Input = {};
      api.answers.closeJob = (input: Input) => {
        sent = input;
        return held.promise;
      };
      await press(closeButton());
      const refused = await refuse((answer) => {
        api.answers[read] = answer;
      }, code);
      const before = onPage();

      await act(async () => held.answer(closed(sent)));
      await settle();
      const said = onPage();
      await press(button("Close"));

      expect(refused.page).toContain(error);
      expect(dialog()).toBeNull();
      expect(before).not.toContain(SAID);
      expect(said).toContain(SAID);
      expect(seenSince([NAME])).toEqual([]);
      expect(onPage()).not.toContain(SAID);
    },
  );
});
