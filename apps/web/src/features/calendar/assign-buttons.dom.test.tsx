// Spec: agent-os/specs/2026-12-24-0732-web-last-old-buttons (B588): Assign. From the calendar page, and
// `AssignJob` as Today mounts it; the API and the signed in person are fakes
// (test/calendar-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blockButton, openCalendar, setUpCalendar } from "../../../test/calendar-page.fake";
import {
  api,
  dialog,
  failed,
  freeTechs,
  inDialog,
  MIKE,
  NOW,
  open,
  press,
  sentTo,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { variantOf } from "../../../test/v4-button.fake";
import { AssignJob, CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const mike = () => dialog()?.querySelector(`[data-tech="${MIKE}"]`);

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  day = setUpCalendar();
  api.answers.getFreeTechs = freeTechs;
});
afterEach(tearDown);

describe("the last old buttons of Assign", () => {
  it("Given the free techs can't be read, then Try again is a v4 secondary button, and a press reads them again", async () => {
    api.answers.getFreeTechs = () => failed("internal");
    await openCalendar(<CalendarPage />);
    await press(blockButton(day.kevin, "Assign tech"));
    const look = variantOf(inDialog("Try again"));
    const before = sentTo("getFreeTechs").length;
    api.answers.getFreeTechs = freeTechs;

    await press(inDialog("Try again"));

    expect(sentTo("getFreeTechs")).toHaveLength(before + 1);
    expect(mike()).not.toBeNull();
    expect(look).toBe("secondary");
  });

  it("Given Assign opened from Today and the job's day can't be read, then the alert has a v4 secondary Try again, and a press reads the day again", async () => {
    const readDay = api.answers.getCalendar;
    api.answers.getCalendar = () => failed("internal");
    await open(
      <AssignJob
        jobId={day.kevin.row.id}
        day="2026-12-22"
        title="Car key"
        now={new Date(NOW)}
        onClose={vi.fn()}
        onChanged={vi.fn()}
        onSent={vi.fn()}
        onLate={vi.fn()}
        returnTo={() => null}
      />,
    );
    const alert = dialog()?.querySelector('[role="alert"]');
    const tryAgain = [...(alert?.querySelectorAll("button") ?? [])].find(
      (one) => words(one) === "Try again",
    );
    const look = variantOf(tryAgain);
    const before = sentTo("getCalendar").length;
    if (readDay) api.answers.getCalendar = readDay;

    await press(tryAgain);

    expect(sentTo("getCalendar")).toHaveLength(before + 1);
    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
    expect(mike()).not.toBeNull();
    expect(look).toBe("secondary");
  });
});
