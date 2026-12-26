// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624): a tech's private notes and days off.
// The whole page in the shell; the API is a fake (test/people-api.fake.ts). Now is 2:10 PM, Tuesday
// Dec 22 2026, Chicago.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  B,
  cached,
  DANI,
  host,
  inDialog,
  MIKE,
  named,
  section,
  sentTo,
  words,
} from "../../../test/jobs-page.fake";
import {
  back,
  calm,
  EVERY,
  hold,
  jobRows,
  member,
  openPage,
  panels,
  panelText,
  press,
  pressRow,
  setBusinesses,
  setUp,
  tearDown,
  without,
  world,
} from "../../../test/people-panel.fake";
import { pickDay } from "../../../test/pick-time.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(() => {
  setUp();
});
afterEach(tearDown);

const off = (firstDay: string, lastDay: string, userId = DANI) => ({
  id: `0193b6a0-7c00-7000-8000-0000000${firstDay.slice(5, 7)}${firstDay.slice(8)}f`,
  userId,
  firstDay,
  lastDay,
});
async function openDani() {
  await openPage("/team");
  await pressRow("Dani Reyes");
}
const daysOff = () => words(section("Days off"));
const field = (name: string) => document.querySelector<HTMLElement>(`[name="${name}"]`);
const pick = (name: string, day: string) => pickDay(field(name), day, press);
async function type(text: string) {
  const area = field("notes") as HTMLTextAreaElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await calm();
}
const notes = () => (field("notes") as HTMLTextAreaElement).value;

describe("days off in the tech panel", () => {
  it("Given a first and a last day, when they are saved, then the row and the word say so; when removed, then they are gone", async () => {
    await openDani();
    const before = daysOff();
    await press(inDialog("Add days off"));
    await pick("firstDay", "2026-12-28");
    await pick("lastDay", "2027-01-02");
    await press(inDialog("Save days off"));
    const saved = daysOff();
    await press(inDialog("Remove days off Dec 28 to Jan 2"));

    expect(before).toContain("No days off planned");
    expect(sentTo("addTimeOff")[0]?.input).toMatchObject({
      params: { businessId: A },
      body: { userId: DANI, firstDay: "2026-12-28", lastDay: "2027-01-02" },
    });
    expect(saved).toContain("Dec 28 to Jan 2");
    expect(saved).toContain("Days off saved");
    expect(saved).toContain("Dani gets no offers on these days");
    expect(daysOff()).toContain("No days off planned");
    expect(daysOff()).toContain("Days off removed");
  });

  it("Given only a first day is picked, then the last day follows it: one day off", async () => {
    await openDani();
    await press(inDialog("Add days off"));
    await press(inDialog("Save days off"));
    const nothingPicked = daysOff();
    await pick("firstDay", "2026-12-28");
    await press(inDialog("Save days off"));

    expect(nothingPicked).toContain("Pick a day");
    expect(sentTo("addTimeOff")).toHaveLength(1);
    expect(world.timeOff).toMatchObject([{ firstDay: "2026-12-28", lastDay: "2026-12-28" }]);
  });

  it("Given days that overlap, then a line says so and what was picked stays", async () => {
    world.timeOff = [off("2026-12-28", "2027-01-02")];
    await openDani();
    await press(inDialog("Add days off"));
    await pick("firstDay", "2027-01-02");
    await press(inDialog("Save days off"));

    expect(daysOff()).toContain("Dani is already off on one of these days");
    expect(words(field("firstDay"))).toContain("Jan 2");
    expect(world.timeOff).toHaveLength(1);
  });

  it("Given another tech's days off, then they don't show here", async () => {
    world.timeOff = [off("2026-12-28", "2027-01-02", MIKE)];

    await openDani();

    expect(daysOff()).toContain("No days off planned");
  });

  it("Given a first day is picked, then an earlier last day can't be picked", async () => {
    await openDani();
    await press(inDialog("Add days off"));
    await pick("firstDay", "2026-12-28");
    await press(field("lastDay"));
    const day = (at: string) => document.querySelector<HTMLButtonElement>(`[data-day="${at}"]`);

    expect(day("2026-12-27")?.disabled).toBe(true);
    expect(day("2026-12-28")?.disabled).toBe(false);
  });

  it("Given the business's time zone can't be read, then the panel says so, and Try again reads it", async () => {
    world.fails.getCalendar = "internal_error";
    await openDani();
    const failed = daysOff();
    world.fails = {};
    await press(named(section("Days off") as HTMLElement, "Try again"));

    expect(failed).toContain("Days off couldn't load.");
    expect(daysOff()).toContain("No days off planned");
  });

  it("Given the days off can't be read, then the panel says so, the rest works, and Try again reads them", async () => {
    world.fails.listTimeOff = "internal_error";
    world.timeOff = [off("2026-12-28", "2027-01-02")];
    await openDani();
    const failed = daysOff();
    const team = words(host).includes("Mike Tan");
    world.fails = {};
    await press(named(section("Days off") as HTMLElement, "Try again"));

    expect(failed).toContain("Days off couldn't load.");
    expect(failed).not.toContain("No days off planned");
    expect(team).toBe(true);
    expect(daysOff()).toContain("Dec 28 to Jan 2");
  });
});

describe("what is typed and not saved", () => {
  const openJob = () =>
    press(section("Today")?.querySelector<HTMLElement>("li button") as HTMLElement);

  it("Given notes and days are not saved, when a job of theirs is opened and left, then both are still there", async () => {
    await openDani();
    await type("Has the van");
    await press(inDialog("Add days off"));
    await pick("firstDay", "2026-12-28");
    const rows = jobRows("Today").length;
    await openJob();
    const gone = field("notes");
    await press(back("Dani Reyes"));

    expect(rows).toBeGreaterThan(0);
    expect(gone).toBeNull();
    expect(notes()).toBe("Has the van");
    expect(words(field("firstDay"))).toContain("Dec 28");
  });

  it("Given the panel is closed and opened again, then they are there; given a save was refused, then not", async () => {
    await openDani();
    await type("Has the van");
    await press(inDialog("Close"));
    await pressRow("Dani Reyes");
    const kept = notes();
    world.fails.setMemberNotes = "permission_denied";
    await press(inDialog("Save notes"));
    const left = cached();
    world.fails = {};
    await press(named(host, "Try again"));
    await pressRow("Dani Reyes");

    expect(kept).toBe("Has the van");
    expect(left).not.toContain("Has the van");
    expect(notes()).toBe("");
  });

  it("Given days are on their way, then other days can't be picked", async () => {
    await openDani();
    await press(inDialog("Add days off"));
    await pick("firstDay", "2026-12-28");
    const release = hold("addTimeOff");
    await press(inDialog("Save days off"));
    const off = ["firstDay", "lastDay"].map((name) => (field(name) as HTMLButtonElement).disabled);
    release();
    await calm();

    expect(off).toEqual([true, true]);
    expect(daysOff()).toContain("Days off saved");
  });

  it("Given a save is refused after a change of business, then the new business's team stays", async () => {
    world.members[B] = [member({ userId: MIKE, name: "Mike Tan" })];
    await setBusinesses({ [A]: EVERY });
    await openDani();
    await type("Has the van");
    const release = hold("setMemberNotes");
    await press(inDialog("Save notes"));
    await setBusinesses({ [B]: EVERY });
    release({ ok: false, error: { code: "permission_denied" } });
    await calm();

    expect(words(host)).toContain("Mike Tan");
  });
});

// Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802)
describe("location in the tech panel", () => {
  const location = () => words(section("Location"));

  it("Given a tech, then location is off; when it is turned on and off, then each is saved at the press and the panel says so", async () => {
    await openDani();
    const before = location();
    await press(inDialog("Turn on location for Dani"));
    const on = location();
    await press(inDialog("Turn off location for Dani"));

    expect(before).toContain("Off");
    expect(on).toContain("Asked to share");
    expect(location()).toContain("Off");
    expect(sentTo("setMemberLocation").map(({ input }) => input.body)).toEqual([
      { businessId: A, userId: DANI, locationOn: true },
      { businessId: A, userId: DANI, locationOn: false },
    ]);
  });

  it("Given the save fails, then the panel says so and it stays off; given it is refused, then the team is hidden", async () => {
    world.fails.setMemberLocation = "internal_error";
    await openDani();
    await press(inDialog("Turn on location for Dani"));
    const failed = location();
    world.fails.setMemberLocation = "permission_denied";
    await press(inDialog("Turn on location for Dani"));

    expect(failed).toContain("Off");
    expect(failed).toContain("Try again");
    expect(panels()).toEqual([]);
    expect(words(host)).not.toContain("Dani Reyes");
  });
});

describe("private notes in the tech panel", () => {
  it("Given notes are typed and saved, then the panel says so and they are there when it opens again; blank clears them", async () => {
    await openDani();
    const before = inDialog("Save notes");
    await type("Has the van. Safes only.");
    await press(inDialog("Save notes"));
    const said = panelText();
    await pressRow("Mike Tan");
    const mikes = notes();
    await pressRow("Dani Reyes");
    const again = notes();
    await type("  ");
    await press(inDialog("Save notes"));

    expect(before).toBeUndefined();
    expect(said).toContain("Notes saved");
    expect(mikes).toBe("");
    expect(again).toBe("Has the van. Safes only.");
    expect(sentTo("setMemberNotes").map((one) => one.input)).toMatchObject([
      { body: { businessId: A, userId: DANI, notes: "Has the van. Safes only." } },
      { body: { notes: "  " } },
    ]);
    expect(notes()).toBe("");
  });

  it("Given the save fails, then a line says so and the text stays", async () => {
    world.fails.setMemberNotes = "internal_error";
    await openDani();
    await type("Has the van");
    await press(inDialog("Save notes"));

    expect(notes()).toBe("Has the van");
    expect(panelText()).not.toContain("Notes saved");
    expect(inDialog("Save notes")).toBeDefined();
  });

  it("Given the save is refused, then the team is hidden", async () => {
    world.fails.setMemberNotes = "permission_denied";
    await openDani();
    await type("Has the van");
    await press(inDialog("Save notes"));

    expect(panels()).toEqual([]);
    expect(words(host)).not.toContain("Dani Reyes");
  });
});

describe("the Team list", () => {
  it("Given a tech who is off today, then their row says until when; before or after, then Active", async () => {
    world.members[A] = [member(), member({ userId: MIKE, name: "Mike Tan" })];
    world.timeOff = [off("2026-12-20", "2026-12-28"), off("2026-12-23", "2026-12-24", MIKE)];

    await openPage("/team");
    const row = (name: string) =>
      words([...host.querySelectorAll("tr")].find((one) => one.textContent?.includes(name)));

    expect(row("Dani Reyes")).toMatch(/Off ?through Dec 28/);
    expect(row("Mike Tan")).toContain("Active");
  });

  it("Given someone who can't see every job, then the days off are not asked for", async () => {
    await setBusinesses({ [A]: without("job.view_all") });

    await openDani();

    expect(EVERY).toContain("job.view_all");
    expect(field("notes")).not.toBeNull();
    expect(section("Days off")).toBeUndefined();
    expect(sentTo("listTimeOff")).toEqual([]);
  });
});
