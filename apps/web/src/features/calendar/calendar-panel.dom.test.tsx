// Spec: agent-os/specs/2026-12-23-1500-web-calendar-v4 (Side panel, States, Permissions). The whole page
// with its hooks; the API and the signed in person are fakes (test/calendar-page.fake.tsx).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  block,
  blockButton,
  calendarAnswer,
  calendarAsks,
  find,
  openCalendar,
  openJob,
  setUpCalendar,
  showWeek,
  tableAnswer,
} from "../../../test/calendar-page.fake";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  button,
  dialog,
  failed,
  freeTechs,
  host,
  inDialog,
  never,
  OWNER,
  ok,
  PANEL,
  press,
  renderAgain,
  sentTo,
  settle,
  shown,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { NewJobOpener } from "../ui";
import { CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  day = setUpCalendar();
});
afterEach(tearDown);

const REFRESH = 15_000;

describe("calendar side panel", () => {
  it("Given a click on a job in Day or Week, when it opens, then it is in the side panel and the calendar stays", async () => {
    await openCalendar(<CalendarPage />);

    await openJob(day.james);
    const inDay = words(dialog());
    const dayStays = host.contains(block(day.kevin));
    await press(inDialog("Close"));
    const closed = dialog();
    await showWeek();
    await openJob(day.omar);

    expect(inDay).toContain("James Carter");
    expect(inDay).toContain("Done");
    expect(dayStays).toBe(true);
    expect(closed).toBeNull();
    expect(words(dialog())).toContain("Omar Haddad");
    expect(host.contains(block(day.kevin))).toBe(true);
    expect(sentTo("getJobDetail").map(({ input }) => input.params?.jobId)).toEqual([
      day.james.row.id,
      day.omar.row.id,
    ]);
  });

  it("Given the panel is open, when another job is pressed, then the panel shows that one", async () => {
    await openCalendar(<CalendarPage />);
    await openJob(day.james);

    await openJob(day.omar);

    expect(words(dialog())).toContain("Omar Haddad");
    expect(words(dialog())).not.toContain("James Carter");
  });

  it("Given the panel is open, when Assign tech is pressed on a block, then its drawer takes the panel's place and the focus", async () => {
    api.answers.getFreeTechs = freeTechs;
    await openCalendar(<CalendarPage />);
    await openJob(day.james);

    blockButton(day.kevin, "Assign tech")?.focus();
    await press(blockButton(day.kevin, "Assign tech"));

    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
    expect(words(dialog())).toContain("Assign to");
    expect(dialog()?.contains(document.activeElement)).toBe(true);
  });

  it("Given an action in the panel, when it lands, then the calendar is read again at once", async () => {
    api.answers.getFreeTechs = freeTechs;
    api.answers.assignJob = () => ok({ job: {}, techNotified: true });
    await openCalendar(<CalendarPage />);
    await openJob(day.kevin);
    const before = calendarAsks().length;

    await press(assignTo("Dani"));

    expect(sentTo("assignJob")).toHaveLength(1);
    expect(calendarAsks().length).toBeGreaterThan(before);
  });

  it("Given a slow or failed read of the job, when it is pressed, then the panel says so and Try again reads it again", async () => {
    await openCalendar(<CalendarPage />);
    api.table = never;
    await openJob(day.james);
    const slow = words(dialog());
    await press(inDialog("Close"));
    api.table = () => failed("internal");
    await openJob(day.omar);
    const broken = words(dialog());
    api.table = tableAnswer;

    await press(inDialog("Try again"));

    expect(slow).toContain("James Carter");
    expect(slow).toContain("Loading");
    expect(broken).toContain("This job couldn't open.");
    expect(words(dialog())).toContain("Omar Haddad");
    expect(words(dialog())).not.toContain("This job couldn't open.");
  });

  it("Given an assign from the panel that fails after it closed, when it lands, then a banner names the job", async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.answers.getFreeTechs = freeTechs;
    api.answers.assignJob = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    await openCalendar(<CalendarPage />);
    await openJob(day.kevin);
    await press(assignTo("Dani"));
    await press(inDialog("Close"));

    act(() => answer(failed("job_not_open")));
    await settle();

    expect(dialog()).toBeNull();
    expect(words(host)).toContain(`#${day.kevin.row.number}`);
  });

  it("Given the panel is open, when the shown business changes, then it closes", async () => {
    await openCalendar(<CalendarPage />);
    await openJob(day.james);
    const before = dialog();
    auth.businesses = { [B]: OWNER };

    await renderAgain();

    expect(before).not.toBeNull();
    expect(dialog()).toBeNull();
  });
});

describe("calendar states", () => {
  it("Given a day or week with no jobs, when it shows, then the page says so and offers New job; another week offers This week too", async () => {
    const newJob = vi.fn();
    const empty = () => find("section");
    const inEmpty = (name: string) =>
      [...(empty()?.querySelectorAll("button") ?? [])].find((one) => words(one) === name);
    await openCalendar(
      <NewJobOpener value={newJob}>
        <CalendarPage />
      </NewJobOpener>,
      [],
    );
    const emptyDay = words(empty());
    await press(inEmpty("New job"));
    await showWeek();
    const emptyWeek = words(empty());
    const offersThisWeek = inEmpty("This week") !== undefined;
    await press(button("Next week"));

    await press(inEmpty("This week"));

    expect(emptyDay).toContain("No jobs");
    expect(newJob).toHaveBeenCalledWith();
    expect(emptyWeek).toContain("No jobs this week");
    expect(offersThisWeek).toBe(false);
    expect(calendarAsks().at(-1)).toMatchObject({ from: "2026-12-21", days: 7 });
  });

  it("Given a slow answer, when nothing is held yet, then the page says it is loading and the toolbar stays", async () => {
    api.answers.getCalendar = never;

    await openCalendar(<CalendarPage />);
    await press(button("Next day"));

    expect(words(host)).toContain("Loading…");
    expect(calendarAsks().at(-1)).toMatchObject({ from: "2026-12-23" });
  });

  it("Given an error, when nothing is held, then the page says so with Try again and the toolbar stays", async () => {
    api.answers.getCalendar = () => failed("internal");
    await openCalendar(<CalendarPage />);
    const broken = words(host);
    const hasArrows = button("Next day") !== undefined;
    api.answers.getCalendar = calendarAnswer;

    await press(button("Try again"));

    expect(broken).toContain("Couldn't load the calendar");
    expect(hasArrows).toBe(true);
    expect(block(day.omar)).toBeDefined();
  });

  it("Given a held calendar, when a reload fails or the browser is offline, then a banner shows above it", async () => {
    await openCalendar(<CalendarPage />);
    api.answers.getCalendar = () => failed("internal");
    await wait(REFRESH);
    const stale = words(host);
    api.answers.getCalendar = () => failed("service_unavailable");

    await wait(REFRESH);

    for (const [text, title] of [
      [stale, "Couldn't refresh"],
      [words(host), "You're offline"],
    ] as const) {
      expect(text.indexOf(title)).toBeGreaterThan(-1);
      expect(text.indexOf("Omar Haddad")).toBeGreaterThan(text.indexOf(title));
    }
  });
});

// Spec: agent-os/specs/2026-12-14-2350-web-calendar and 2026-12-15-0010-web-week-view (Live).
describe("calendar live", () => {
  it("Given Day or Week on screen and the tab visible, when 15 s pass, then the same day or week is asked again", async () => {
    await openCalendar(<CalendarPage />);
    const day = [calendarAsks().length, sentTo("getBoard").length];
    await wait(REFRESH);
    const dayAgain = [calendarAsks().length, sentTo("getBoard").length];
    const lastDay = calendarAsks().at(-1);
    await showWeek();
    const week = calendarAsks().length;

    await wait(REFRESH);

    expect(day).toEqual([1, 1]);
    expect(dayAgain).toEqual([2, 2]);
    expect(lastDay).toMatchObject({ from: "2026-12-22", days: 1 });
    expect(calendarAsks()).toHaveLength(week + 1);
    expect(calendarAsks().at(-1)).toMatchObject({ from: "2026-12-21", days: 7 });
  });
});

describe("calendar permissions", () => {
  it("Given a 403 or 404 after a day was held, when it lands, then no job, tech name or open panel stays on screen", async () => {
    await openCalendar(<CalendarPage />);
    await openJob(day.james);
    const before = shown();
    api.answers.getCalendar = () => failed("permission_denied");

    await wait(REFRESH);

    expect(before).toContain("James Carter");
    expect(shown()).toContain("Couldn't load the calendar");
    expect(shown()).not.toMatch(/James Carter|Omar Haddad|Dani|Mike|Carlos/);
    expect(dialog()).toBeNull();
  });

  it("Given a person with no business giving `job.view_all`, when the page opens, then it says so and asks nothing", async () => {
    auth.businesses = { [A]: ["job.view_own"] };

    await openCalendar(<CalendarPage />);

    expect(words(host)).toContain("No access to the calendar");
    expect(button("Next day")).toBeUndefined();
    expect(api.sent).toEqual([]);
  });

  it("Given two businesses, when the calendar opens, then every read asks the first one by id", async () => {
    auth.businesses = { [B]: OWNER, [A]: OWNER };

    await openCalendar(<CalendarPage />);
    await openJob(day.omar);

    const asked = api.sent.map(({ input }) => (input.query ?? input.body)?.businessId);
    expect(sentTo("getBoard")).toHaveLength(1);
    expect(sentTo("getJobDetail")).toHaveLength(1);
    expect(new Set(asked)).toEqual(new Set([A]));
  });
});
