// Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470): Assign and move, in the shared
// side panel. The whole page with its hooks; the API and the signed in person are fakes
// (test/calendar-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blockButton, find, openCalendar, setUpCalendar } from "../../../test/calendar-page.fake";
import {
  api,
  checkOf,
  dialog,
  dimmed,
  escapeIn,
  failed,
  freeTechs,
  inDialog,
  isShared,
  MIKE,
  PANEL,
  press,
  room,
  sentTo,
  settle,
  setWindowWidth,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const look = () => ({
  title: words(dialog()?.querySelector("h2")),
  shared: isShared(dialog()),
  dimmed: dimmed() !== null,
  room: room() !== undefined,
});
const techButton = (id: string) => dialog()?.querySelector<HTMLElement>(`[data-tech="${id}"]`);
const assignKevin = () => blockButton(day.kevin, "Assign tech");

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  day = setUpCalendar();
  api.answers.getFreeTechs = freeTechs;
});
afterEach(tearDown);

describe("assign and move in the shared panel", () => {
  it("Given a calendar 1200 px or wider, when Assign tech is pressed, then it is in the shared panel beside the calendar, which keeps its room, is not dimmed and shows the preview of the picked tech", async () => {
    setWindowWidth(1200);
    await openCalendar(<CalendarPage />);
    const before = room();

    await press(assignKevin());
    await press(techButton(MIKE));

    expect(before).toBeUndefined();
    expect(look()).toEqual({ title: "Car key", shared: true, dimmed: false, room: true });
    expect(room()?.contains(find("[data-preview]"))).toBe(true);
  });

  it("Given a picked tech whose column is out of sight beside the panel, then their preview comes into view", async () => {
    const seen = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => undefined);
    await openCalendar(<CalendarPage />);
    await press(assignKevin());

    await press(techButton(MIKE));

    expect(seen.mock.contexts).toEqual([find("[data-preview]")]);
    seen.mockRestore();
  });

  it("Given Assign is open, when a job is pressed, then the job's panel takes its place with the focus in it", async () => {
    await openCalendar(<CalendarPage />);
    await press(assignKevin());

    await press(blockButton(day.omar, "Omar Haddad"));
    await settle();

    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
    expect(look()).toMatchObject({ title: "Omar Haddad", room: true });
    expect(dialog()?.contains(document.activeElement)).toBe(true);
  });

  it("Given Assign is open, when Move is pressed on another job, then the panel shows that job", async () => {
    await openCalendar(<CalendarPage />);
    await press(assignKevin());

    await press(blockButton(day.omar, "Move"));

    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
    expect(look()).toEqual({ title: "Rekey, 2 locks", shared: true, dimmed: false, room: true });
  });

  it("Given a page under 1200 px, when Assign is open, then the page is dimmed", async () => {
    setWindowWidth(1199);
    await openCalendar(<CalendarPage />);

    await press(assignKevin());

    expect(look()).toMatchObject({ shared: true, dimmed: true });
  });

  it("Given Assign is open, when Cancel is pressed, then the focus is back on the button that opened it", async () => {
    await openCalendar(<CalendarPage />);
    assignKevin()?.focus();
    await press(assignKevin());
    const shared = isShared(dialog());
    const focusIn = dialog()?.contains(document.activeElement);

    await press(inDialog("Cancel"));

    expect(shared).toBe(true);
    expect(focusIn).toBe(true);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(assignKevin());
  });

  it("Given a busy tech, when Escape is pressed in the check, then only the check closes and Assign stays", async () => {
    api.answers.assignJob = () => failed("tech_busy");
    await openCalendar(<CalendarPage />);
    await press(assignKevin());
    await press(techButton(MIKE));
    await press(inDialog("Assign to Mike"));

    await escapeIn(checkOf("busy then"));

    expect(sentTo("assignJob")).toHaveLength(1);
    expect(checkOf("busy then")).toBeUndefined();
    expect(look()).toMatchObject({ title: "Car key", shared: true });
    expect(dialog()?.contains(document.activeElement)).toBe(true);
  });
});
