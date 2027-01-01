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
  column,
  columns,
  find,
  headOf,
  openCalendar,
  openJob,
  setUpCalendar,
  showWeek,
  tableAnswer,
  weekRow,
  weekRows,
  world,
} from "../../../test/calendar-page.fake";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  badgeIn,
  button,
  dialog,
  failed,
  freeTechs,
  host,
  inDialog,
  later,
  MIKE,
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
import { couldntChange, refused, saveNewTime } from "../../../test/late-edit.fake";
import { NewJobOpener } from "../ui";
import { CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  day = setUpCalendar();
});
afterEach(() => {
  vi.restoreAllMocks();
  tearDown();
});

const REFRESH = 15_000;
/** Over an empty grid with a time ahead to book. */
const NOTE = "Nothing booked yet";

/** The job changes in the API: its row in the calendar and in the Jobs table. */
const change = (one: typeof day.omar, parts: Partial<typeof day.omar.row>) => {
  world.jobs = world.jobs.map((held) =>
    held === one ? { ...held, row: { ...held.row, ...parts } } : held,
  );
};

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

  // Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B550).
  it("Given a job opened from Calendar, when its edit is refused after the panel closed, then that page shows the line", async () => {
    const save = later();
    api.answers.editJob = () => save.promise;
    await openCalendar(<CalendarPage />);
    await openJob(day.omar);
    await saveNewTime();
    await press(inDialog("Close"));

    save.answer(refused(409, "tech_busy"));
    await settle();

    expect(dialog()).toBeNull();
    expect(words(host)).toContain(couldntChange(day.omar.row));
    expect(words(host)).toContain("The tech has another job then.");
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

describe("calendar side panel stays", () => {
  it.each(["Next day", "Previous day", "Week"])(
    "Given the panel is open, when %s is pressed and the read is slow, then the same panel stays with what it holds",
    async (name) => {
      await openCalendar(<CalendarPage />);
      await openJob(day.james);
      const panel = dialog();
      const reads = sentTo("getJobDetail").length;
      api.answers.getCalendar = never;

      await (name === "Week" ? showWeek() : press(button(name)));

      expect(words(host)).toContain("Loading…");
      expect(panel).not.toBeNull();
      expect(dialog()).toBe(panel);
      expect(words(panel)).toContain("James Carter");
      expect(sentTo("getJobDetail")).toHaveLength(reads);
    },
  );

  it("Given the panel is open, when the job changes and 15 s pass, then the panel says so with its block", async () => {
    await openCalendar(<CalendarPage />);
    await openJob(day.omar);
    const before = badgeIn(dialog()).words;
    change(day.omar, { status: "on_the_way" });

    await wait(REFRESH);

    expect(before).toBe("Accepted");
    expect(badgeIn(block(day.omar)).words).toBe("On the way");
    expect(badgeIn(dialog()).words).toBe("On the way");
  });

  it("Given the panel is open, when the job moves to another time, then its row is found by its number, wherever it stands", async () => {
    await openCalendar(<CalendarPage />);
    await openJob(day.omar);
    const start = "2026-12-23T00:30:00.000Z";
    change(day.omar, { start });

    await wait(2 * REFRESH);

    expect(api.asked.at(-1)).toMatchObject({ q: `#${day.omar.row.number}` });
    expect(words(dialog())).toContain("6:30 PM");
  });

  it("Given the panel is open, when the tab is hidden, then nothing is asked", async () => {
    await openCalendar(<CalendarPage />);
    await openJob(day.omar);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    const before = api.sent.length;

    await wait(2 * REFRESH);

    expect(api.sent).toHaveLength(before);
  });

  it.each(["at once", "after its loading panel"])(
    "Given a job that opened %s, when Close is pressed, then the focus is back on its block",
    async (when) => {
      let answer: () => void = () => undefined;
      await openCalendar(<CalendarPage />);
      if (when !== "at once") {
        api.table = (body) =>
          new Promise((resolve) => {
            answer = () => resolve(tableAnswer(body));
          });
      }
      const pressed = block(day.james).querySelector("button");
      pressed?.focus();
      await press(pressed);
      const isLoading = words(dialog()).includes("Loading");
      act(() => answer());
      await settle();
      const inPanel = dialog()?.contains(document.activeElement);

      await press(inDialog("Close"));

      expect(isLoading).toBe(when !== "at once");
      expect(inPanel).toBe(true);
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(pressed);
    },
  );
});

// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
describe("calendar days off", () => {
  const off = (techId: string, firstDay: string, lastDay: string) => ({
    id: `${techId.slice(0, -2)}f${techId.slice(-1)}`,
    userId: techId,
    firstDay,
    lastDay,
  });

  it("Given a tech who is off, then the Day says until when and the Week which days; the others keep their words", async () => {
    api.answers.listTimeOff = () => ok({ timeOff: [off(MIKE, "2026-12-22", "2027-01-02")] });
    await openCalendar(<CalendarPage />);
    const today = headOf("Mike Tan");
    const dani = headOf("Dani Reyes");
    await showWeek();

    expect(today).toContain("off through Jan 2");
    expect(dani).not.toContain("off");
    expect(headOf("Mike Tan")).toContain("off Dec 22 to Jan 2");
    expect(sentTo("listTimeOff")[0]?.input).toMatchObject({
      params: { businessId: A },
      query: { from: "2026-12-22" },
    });
  });

  it("Given the days off can't be read, then the calendar shows as before", async () => {
    api.answers.listTimeOff = () => failed("internal_error");

    await openCalendar(<CalendarPage />);

    expect(headOf("Mike Tan")).not.toContain("off");
    expect(columns()).toHaveLength(4);
  });
});

describe("calendar states", () => {
  // Spec: agent-os/specs/2026-12-23-2100-empty-states (B558): an empty calendar is still a calendar.
  it("Given a day with no jobs, when Day shows, then the hours and every column are there and a free time starts New job", async () => {
    const newJob = vi.fn();
    await openCalendar(
      <NewJobOpener value={newJob}>
        <CalendarPage />
      </NewJobOpener>,
      [],
    );
    await press(button("Next day"));
    const slots = column("Mike Tan")?.querySelectorAll<HTMLElement>("[data-slot]");

    await press(slots?.[0]);

    expect(columns()).toEqual(["Needs a tech", "Dani Reyes", "Mike Tan", "Carlos Mendez"]);
    expect(headOf("Mike Tan")).toMatch(/No jobs$/);
    expect(words(host)).toContain("8 AM");
    expect(words(host)).toContain(NOTE);
    expect(newJob).toHaveBeenCalledWith(undefined, {
      businessId: A,
      scheduledAt: "2026-12-23T06:00:00.000Z",
      techId: MIKE,
    });
  });

  it("Given a week with no jobs, when Week shows, then the days and a row per tech are there, and a day's head opens it", async () => {
    await openCalendar(
      <NewJobOpener value={vi.fn()}>
        <CalendarPage />
      </NewJobOpener>,
      [],
    );
    await showWeek();
    const rows = weekRows();
    const days = weekRow("Mike Tan")?.querySelectorAll("[data-day]").length;
    const week = words(host);

    await press([...host.querySelectorAll("th button")][3] as HTMLElement);

    expect(rows).toEqual(["Needs a tech", "Dani Reyes", "Mike Tan", "Carlos Mendez"]);
    expect(days).toBe(7);
    expect(week).toContain(NOTE);
    expect(calendarAsks().at(-1)).toMatchObject({ from: "2026-12-25", days: 1 });
  });

  it("Given a past day or week with no jobs, or a day with a job, when it shows, then the grid has no note", async () => {
    const page = (
      <NewJobOpener value={vi.fn()}>
        <CalendarPage />
      </NewJobOpener>
    );
    await openCalendar(page);
    const withJobs = words(host);
    await openCalendar(page, []);
    await press(button("Previous day"));
    const yesterday = [words(host), columns().length] as const;
    await showWeek();
    await press(button("Previous 7 days"));

    expect(withJobs).not.toContain(NOTE);
    expect(yesterday[0]).not.toContain(NOTE);
    expect(yesterday[1]).toBe(4);
    expect(words(host)).not.toContain(NOTE);
    expect(weekRows()).toHaveLength(4);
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
    expect(calendarAsks().at(-1)).toMatchObject({ from: "2026-12-22", days: 7 });
  });
});

describe("calendar permissions", () => {
  it("Given no `job.create`, when a day has no jobs, then the grid shows and New job is not offered", async () => {
    auth.businesses = { [A]: OWNER };

    await openCalendar(
      <NewJobOpener value={vi.fn()}>
        <CalendarPage />
      </NewJobOpener>,
      [],
    );

    expect(columns()).toHaveLength(4);
    expect(words(host)).not.toContain(NOTE);
    expect(find("[data-slot]")).toBeNull();
  });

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

    const asked = api.sent.map(
      ({ input }) => input.params?.businessId ?? (input.query ?? input.body)?.businessId,
    );
    expect(sentTo("getBoard")).toHaveLength(1);
    expect(sentTo("getJobDetail")).toHaveLength(1);
    expect(new Set(asked)).toEqual(new Set([A]));
  });
});
