// The Settle-up day row of Settings, Business (B474). Its lines are B195's
// (agent-os/specs/2026-12-21-0630-settle-up-day), moved from the Business details drawer. Spec:
// agent-os/specs/2026-12-23-0013-web-settings-business. Clock: Monday, Dec 21, 2026, 10:00 in New York.
// Assumed markup: test/settings-page.fake.tsx, and the list's label is "Day": one `<option>` per
// weekday, value the API weekday (0 Sunday to 6 Saturday); Friday's text also says "Default".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  business,
  callsOf,
  cancel,
  choose,
  edit,
  field,
  isOpen,
  list,
  open,
  row,
  save,
  says,
  setUp,
  tearDown,
  type,
  words,
  world,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const ROW = "Settle-up day";
const day = () => list(ROW);
const dayShown = () => words(day().options[day().selectedIndex]);
const patches = () => callsOf("updateBusinessDetails");

async function openRow() {
  await open(pages);
  await edit(ROW);
}
/** Picks the day by its name, as in the list. */
async function pickDay(name: string) {
  const option = [...day().options].find((one) => words(one).startsWith(name));
  if (!option) throw new Error(`no ${name} in Day`);
  await choose(day(), option.value);
}

beforeEach(() => {
  setUp();
  vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
  world.details[A] = business({ timeZone: "America/New_York" });
});
afterEach(tearDown);

describe("Settle-up day row (B195)", () => {
  it('Given Settle-up day is open, then a "Day" field shows the saved day and the line says "This week closes Fri, Dec 25. You still close each settle-up yourself."', async () => {
    await openRow();

    const label = [...row(ROW).querySelectorAll("label")].find((one) =>
      words(one).startsWith("Day"),
    );
    expect(label?.querySelector("select") ?? document.getElementById(label?.htmlFor ?? "")).toBe(
      day(),
    );
    expect(dayShown()).toMatch(/^Friday/);
    expect(says(ROW)).toContain(
      "This week closes Fri, Dec 25. You still close each settle-up yourself.",
    );
  });

  it("Given Settle-up day is open, then the days are Monday to Sunday with Default on Friday", async () => {
    await openRow();

    const options = [...day().options].map((o) => ({ text: words(o), value: o.value }));

    expect(options.map((o) => o.text.replace(/\s*\(?Default\)?\s*/, ""))).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    expect(options.map((o) => o.value)).toEqual(["1", "2", "3", "4", "5", "6", "0"]);
    expect(options.filter((o) => o.text.includes("Default")).map((o) => o.value)).toEqual(["5"]);
  });

  it('Given Settle-up day is open, then a picked day shows its next date and "You still close each settle-up yourself." before Save', async () => {
    await openRow();

    await pickDay("Monday");

    expect(dayShown()).toBe("Monday");
    expect(says(ROW)).toContain(
      "This week closes Mon, Dec 21. You still close each settle-up yourself.",
    );
    expect(patches()).toEqual([]);
  });

  it("Given Monday is picked, when Save is pressed, then only `{ settleUpWeekday: 1 }` is sent", async () => {
    await openRow();
    await pickDay("Monday");
    world.nextOn = "2026-12-21";

    await save(ROW);

    expect(patches()).toEqual([{ params: { businessId: A }, body: { settleUpWeekday: 1 } }]);
    expect(isOpen(ROW)).toBe(false);
    expect(says(ROW)).toContain("Monday");
    expect(says(ROW)).toContain("This week closes Mon, Dec 21");
  });

  it("Given the owner changed the name but not the day, when they press Save, then `settleUpWeekday` is not sent", async () => {
    await openRow();
    const saved = dayShown();
    await cancel(ROW);
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");

    await save("Name");

    expect(saved).toMatch(/^Friday/);
    expect(patches()).toEqual([{ params: { businessId: A }, body: { name: "Bright Home Locks" } }]);
  });

  it("Given the owner picks a day and presses Cancel, when the row opens again, then it shows the saved day", async () => {
    await openRow();
    await pickDay("Monday");

    await cancel(ROW);
    await edit(ROW);

    expect(patches()).toEqual([]);
    expect(dayShown()).toMatch(/^Friday/);
    expect(says(ROW)).toContain("This week closes Fri, Dec 25.");
  });
});
