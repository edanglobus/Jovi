// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): the calendar after a refusal. The whole page
// on the app's query client, every draw looked at (test/after-refusal.fake.tsx); the API and the signed
// in person are fakes (test/calendar-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  askInto500,
  OnAppClient,
  REFUSALS,
  type Refusal,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  blockButton,
  calendarAnswer,
  calendarAsks,
  find,
  openCalendar,
  setUpCalendar,
} from "../../../test/calendar-page.fake";
import {
  api,
  dialog,
  failed,
  freeTechs,
  host,
  inDialog,
  later,
  MIKE,
  NOW,
  named,
  open,
  press,
  settle,
  shown,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { AssignJob, CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const ERROR = "Couldn't load the calendar";
const REFRESH_MS = 15_000;
const JOBS = ["Kevin Brooks", "James Carter", "Omar Haddad"];
const setCalendar = (answer: () => unknown) => {
  api.answers.getCalendar = answer;
};
const openPage = () =>
  openCalendar(
    <OnAppClient>
      <CalendarPage />
    </OnAppClient>,
  );

/** Assign as Today opens it: it goes once it says it closed. */
function OnToday({ jobId }: { jobId: string }) {
  const [isOpen, setIsOpen] = useState(true);
  if (!isOpen) return null;
  return (
    <AssignJob
      jobId={jobId}
      day="2026-12-22"
      title="Car key"
      now={new Date(NOW)}
      onClose={() => setIsOpen(false)}
      onChanged={() => undefined}
      onSent={() => undefined}
      onLate={() => undefined}
      returnTo={() => null}
    />
  );
}

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  day = setUpCalendar();
  api.answers.getFreeTechs = freeTechs;
  startAppClient();
});
afterEach(tearDown);

describe("Calendar: a refusal, then a 500", () => {
  it.each(REFUSALS)(
    "Given the calendar is refused (%s), when the next read gets a 500, then no job shows",
    async (code) => {
      await openPage();
      const held = JOBS.filter((name) => shown().includes(name));

      const refused = await refuse(setCalendar, code);
      await askInto500(setCalendar);

      expect(held).toEqual(JOBS);
      expect(refused.page).toContain(ERROR);
      expect(seenSince(JOBS)).toEqual([]);
      expect(find("[data-job]")).toBeNull();
    },
  );

  it.each(REFUSALS)(
    "Given the calendar is refused with Assign open (%s), then the panel closes and stays closed",
    async (code) => {
      await openPage();
      await press(blockButton(day.kevin, "Assign tech"));
      const held = words(dialog()).includes("88 Elm St");

      const refused = await refuse(setCalendar, code);
      api.answers.getCalendar = calendarAnswer;
      await askAgain();

      expect(held).toBe(true);
      expect(refused.panel).toBe("");
      expect(find("[data-job]")).not.toBeNull();
      expect(dialog()).toBeNull();
    },
  );
});

describe("Calendar: a failed call's line after a refusal (B700)", () => {
  // A job number written out reads as a hex color to the token guard (css-variables.test.ts).
  const LATE = `Couldn't assign Car key · #${1001}`;

  it.each(REFUSALS.flatMap((code) => (["Try again", "Next day"] as const).map((go) => [code, go])))(
    "Given a line that names a job and the calendar is refused (%s), when %s is pressed, then no line shows until a good read, which brings it back",
    async (code, go) => {
      await openPage();
      const assign = later();
      api.answers.assignJob = () => assign.promise;
      await press(blockButton(day.kevin, "Assign tech"));
      await press(dialog()?.querySelector(`[data-tech="${MIKE}"]`));
      await press(inDialog("Assign to Mike"));
      await press(inDialog("Cancel"));
      assign.answer(failed("job_not_open"));
      await settle();
      const said = shown().includes(LATE);

      const refused = await refuse(setCalendar, code as Refusal);
      const read = later();
      setCalendar(() => read.promise);
      const asked = calendarAsks().length;
      await press(named(host, go as string));
      const waiting = { asks: calendarAsks().length, page: shown(), seen: seenSince([LATE]) };
      read.answer(calendarAnswer({ query: calendarAsks().at(-1) as never }));
      await settle();

      expect(said).toBe(true);
      expect(refused.page).toContain(ERROR);
      expect(waiting.asks).toBe(asked + 1);
      expect(waiting.page).not.toContain(ERROR);
      expect(waiting.seen).toEqual([]);
      expect(shown()).toContain(LATE);
    },
  );
});

describe("Today's Assign: a refusal", () => {
  it.each(REFUSALS)(
    "Given the calendar is refused with Today's Assign open (%s), then the panel closes and stays closed",
    async (code) => {
      await open(
        <OnAppClient>
          <OnToday jobId={day.kevin.row.id} />
        </OnAppClient>,
      );
      const held = words(dialog()).includes("88 Elm St");

      const refused = await refuse(setCalendar, code);
      api.answers.getCalendar = calendarAnswer;
      await askAgain();

      expect(held).toBe(true);
      expect(refused.panel).toBe("");
      expect(seenSince(["88 Elm St", "Kevin Brooks"])).toEqual([]);
      expect(dialog()).toBeNull();
    },
  );
});

describe("Calendar: `no_business` is a refusal", () => {
  it('Given Calendar gets `no_business`, then the page shows its error, not the held rows under "Couldn\'t refresh"', async () => {
    await openPage();

    const refused = await refuse(setCalendar, "no_business");

    expect(refused.page).toContain(ERROR);
    expect(refused.page).not.toContain("Couldn't refresh");
    expect(refused.page).not.toContain("James Carter");
  });

  it("Given the calendar gets `no_business`, then it is not asked again every 15 s", async () => {
    await openPage();
    const opened = calendarAsks().length;
    await wait(REFRESH_MS);
    const polled = calendarAsks().length;
    await refuse(setCalendar, "no_business");
    const asked = calendarAsks().length;

    for (let i = 0; i < 3; i += 1) await wait(REFRESH_MS);

    expect(polled).toBe(opened + 1);
    expect(calendarAsks()).toHaveLength(asked);
  });
});
