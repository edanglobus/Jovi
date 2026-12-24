// Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470): Assign and move, in the shared
// side panel. The whole page with its hooks; the API and the signed in person are fakes
// (test/calendar-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blockButton, find, openCalendar, setUpCalendar } from "../../../test/calendar-page.fake";
import {
  api,
  checkOf,
  DANI,
  dialog,
  dimmed,
  escapeIn,
  failed,
  freeTechs,
  host,
  inDialog,
  isShared,
  isSharedCheck,
  later,
  MIKE,
  named,
  ok,
  PANEL,
  press,
  pressAt,
  pressBeside,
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

// Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B549).
describe("the busy check over Assign", () => {
  async function openBusy() {
    api.answers.assignJob = () => failed("tech_busy");
    await openCalendar(<CalendarPage />);
    await press(assignKevin());
    await press(techButton(MIKE));
    await press(inDialog("Assign to Mike"));
  }
  const check = () => checkOf("Mike is busy then");
  const inCheck = (name: string) => named(check() ?? document.createElement("p"), name);

  it("Given a busy tech in Assign, then the check is the shared dialog, and its main button is the safe one: Pick another tech", async () => {
    await openBusy();

    const buttons = [...(check()?.querySelectorAll("button") ?? [])].slice(-2);

    expect(check()?.getAttribute("role")).toBe("alertdialog");
    expect(isSharedCheck(check())).toBe(true);
    expect(buttons.map(words)).toEqual(["Assign to Mike anyway", "Pick another tech"]);
    // The shared `Button`'s main look: the ink border.
    expect(buttons.map((one) => one.classList.contains("border-text-primary"))).toEqual([
      false,
      true,
    ]);
  });

  it("Given a busy tech in Assign and techs free then, when a free tech is pressed in the check, then that tech is picked and the check closes", async () => {
    await openBusy();
    const shared = isSharedCheck(check());

    await press(inCheck("Dani"));

    expect(shared).toBe(true);
    expect(check()).toBeUndefined();
    expect(techButton(DANI)?.getAttribute("aria-pressed")).toBe("true");
    expect(inDialog("Assign to Dani")).toBeDefined();
    expect(sentTo("assignJob")).toHaveLength(1);
  });

  it("Given that check on a page under 1200 px, when the check or the dimmed page is pressed, then Assign stays open", async () => {
    setWindowWidth(1000);
    await openBusy();
    const shared = isSharedCheck(check());

    await pressAt(check()?.querySelector("h2"));
    await pressBeside(check());

    expect(shared).toBe(true);
    expect(check()).toBeDefined();
    expect(look().title).toBe("Car key");
  });
});

describe("an answer of one job while another is open", () => {
  /** Kevin's assign to Mike on its way, then Omar's Move open with Mike picked. */
  async function sendKevinsThenOmar() {
    const kevins = later();
    api.answers.assignJob = () => kevins.promise;
    await openCalendar(<CalendarPage />);
    await press(assignKevin());
    await press(techButton(MIKE));
    await press(inDialog("Assign to Mike"));
    await press(blockButton(day.omar, "Move"));
    await press(techButton(MIKE));
    return kevins;
  }
  const omarsPick = () => ({
    title: look().title,
    picked: techButton(MIKE)?.getAttribute("aria-pressed"),
  });
  const OMARS = { title: "Rekey, 2 locks", picked: "true" };
  // A job number written out reads as a hex color to the token guard (css-variables.test.ts).
  const LATE = `Couldn't assign Car key · #${1001}`;

  it("Given Assign was sent for one job and Move is open on another, when the first goes through, then the open panel and its pick stay", async () => {
    const kevins = await sendKevinsThenOmar();

    kevins.answer(ok({ job: {} }));
    await settle();

    expect(omarsPick()).toEqual(OMARS);
    expect(words(host)).not.toContain(LATE);
  });

  it.each([
    ["no answer", "network"],
    ["a busy tech", "tech_busy"],
  ])(
    "Given Assign was sent for one job and Move is open on another, when the first fails (%s), then a line on the page names that job, and the open panel shows nothing of it",
    async (_case, code) => {
      const kevins = await sendKevinsThenOmar();

      kevins.answer(failed(code));
      await settle();

      expect(words(host)).toContain(LATE);
      expect(omarsPick()).toEqual(OMARS);
      expect(words(dialog())).not.toContain("Couldn't assign");
      expect(inDialog("Try again")).toBeUndefined();
      expect(checkOf("busy then")).toBeUndefined();
      expect(sentTo("assignJob")).toHaveLength(1);
    },
  );

  it("Given an assign is on its way, when Move is pressed for another job, then that one is sent too", async () => {
    await sendKevinsThenOmar();
    const isOff = inDialog("Move to Mike")?.hasAttribute("disabled");

    await press(inDialog("Move to Mike"));

    expect(isOff).toBe(false);
    expect(sentTo("takeBackJob").map(({ input }) => input.params)).toEqual([
      { jobId: day.omar.row.id },
    ]);
  });

  it("Given a job whose assign is on its way, when it is opened again, then its button is off, and a busy answer opens the check for the tech that was sent", async () => {
    const kevins = await sendKevinsThenOmar();
    await press(assignKevin());
    await press(techButton(DANI));
    const isOff = inDialog("Assign to Dani")?.hasAttribute("disabled");

    kevins.answer(failed("tech_busy"));
    await settle();

    expect(isOff).toBe(true);
    expect(checkOf("Mike is busy then")).toBeDefined();
  });

  it("Given Assign was closed while it was sent, when it fails, then the page says so until the line is closed", async () => {
    const kevins = later();
    api.answers.assignJob = () => kevins.promise;
    await openCalendar(<CalendarPage />);
    await press(assignKevin());
    await press(techButton(MIKE));
    await press(inDialog("Assign to Mike"));
    await press(inDialog("Cancel"));

    kevins.answer(failed("job_not_open"));
    await settle();
    const said = words(host).includes(LATE);
    await press(named(host, "Close"));

    expect(said).toBe(true);
    expect(words(host)).not.toContain(LATE);
  });
});
