// Settings, Business (B474): one row at a time opens in place, and the address and time zone rows.
// Spec: agent-os/specs/2026-12-23-0013-web-settings-business (Edit in place, Address, Time zone).
// Assumed markup: test/settings-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  business,
  callsOf,
  cancel,
  choose,
  edit,
  failed,
  field,
  hold,
  inRow,
  isOpen,
  lineUnder,
  list,
  noConnection,
  open,
  press,
  pressEscape,
  row,
  save,
  says,
  setUp,
  sidebar,
  tearDown,
  type,
  world,
  writes,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const show = () => open(pages);
const patches = () => callsOf("updateBusinessDetails");
const patch = (body: Record<string, unknown>) => ({ params: { businessId: A }, body });

beforeEach(setUp);
afterEach(tearDown);

describe("Edit in place", () => {
  it("Given Edit on Name, then only that row opens, its field has the saved value and the focus", async () => {
    await show();

    await edit("Name");

    const opened = ["Name", "Phone", "Address", "Google reviews", "Tech share", "Time zone"].filter(
      isOpen,
    );
    expect(opened).toEqual(["Name"]);
    expect(field("Name").value).toBe("Bright Home Services");
    expect(document.activeElement).toBe(field("Name"));
  });

  it("Given a changed name, when Save is pressed, then one PATCH sends only `{ name }`, the row closes and shows the new name, and focus is back on its Edit", async () => {
    await show();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");

    await save("Name");

    expect(writes()).toEqual([
      { id: "updateBusinessDetails", input: patch({ name: "Bright Home Locks" }) },
    ]);
    expect(isOpen("Name")).toBe(false);
    expect(says("Name")).toContain("Bright Home Locks");
    expect(inRow("Name", "Edit")).toBeDefined();
    expect(document.activeElement).toBe(inRow("Name", "Edit"));
  });

  it.each(["Cancel", "Escape"])(
    "Given a changed value, when %s is pressed, then nothing is sent and the saved value shows, also when opened again",
    async (way) => {
      await show();
      await edit("Name");
      await type(field("Name"), "Bright Home Locks");

      await (way === "Cancel" ? cancel("Name") : pressEscape(field("Name")));
      const closed = says("Name");
      const wasOpen = isOpen("Name");
      await edit("Name");

      expect(wasOpen).toBe(false);
      expect(closed).toContain("Bright Home Services");
      expect(field("Name").value).toBe("Bright Home Services");
      expect(writes()).toEqual([]);
    },
  );

  it("Given nothing changed, when Save is pressed, then nothing is sent and the row closes", async () => {
    await show();
    await edit("Name");
    const wasOpen = isOpen("Name");

    await save("Name");

    expect(wasOpen).toBe(true);
    expect(isOpen("Name")).toBe(false);
    expect(writes()).toEqual([]);
  });

  it('Given an open row with changes, when another Edit is pressed, then the typed value stays, the other row does not open and "Save or cancel this first." shows', async () => {
    await show();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");

    await edit("Phone");

    expect(isOpen("Phone")).toBe(false);
    expect(isOpen("Name")).toBe(true);
    expect(field("Name").value).toBe("Bright Home Locks");
    expect(says("Name")).toContain("Save or cancel this first.");
    expect(row("Name").contains(document.activeElement)).toBe(true);
    expect(writes()).toEqual([]);
  });

  it('Given "Save or cancel this first." shows, when the typed value is back to the saved one, then the line goes and another Edit opens', async () => {
    await show();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");
    await edit("Phone");
    const held = says("Name");

    await type(field("Name"), "Bright Home Services");
    const back = says("Name");
    await edit("Phone");

    expect(held).toContain("Save or cancel this first.");
    expect(back).not.toContain("Save or cancel this first.");
    expect(isOpen("Phone")).toBe(true);
  });

  it("Given a save on its way, then the open row's fields are read-only; given it fails, then they can be typed in again", async () => {
    world.failing.updateBusinessDetails = failed("database_busy", 503);
    await show();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");
    const before = field("Name").readOnly;
    const release = hold("updateBusinessDetails");

    await save("Name");
    const during = field("Name").readOnly;
    await release();

    expect([before, during, field("Name").readOnly]).toEqual([false, true, false]);
  });

  it("Given an address on its way, then all its fields are read-only", async () => {
    await show();
    await edit("Address");
    await type(field("Address", "Street"), "88 Oak Lawn Ave");
    const release = hold("updateBusinessDetails");

    await save("Address");
    const during = [...row("Address").querySelectorAll("input")].map((one) => one.readOnly);
    await release();

    expect(during).toEqual([true, true, true, true, true]);
  });

  it("Given a time zone on its way, then its list is off", async () => {
    await show();
    await edit("Time zone");
    await choose(list("Time zone"), "Pacific/Honolulu");
    const release = hold("updateBusinessDetails");

    await save("Time zone");
    const during = list("Time zone").disabled;
    await release();

    expect(during).toBe(true);
  });

  it("Given an open row with no changes, when another Edit is pressed, then the first closes and the other opens", async () => {
    await show();
    await edit("Name");

    await edit("Phone");

    expect(isOpen("Name")).toBe(false);
    expect(isOpen("Phone")).toBe(true);
    expect(field("Phone").value).toBe("(214) 555-0142");
  });

  it("Given a save on its way, when Save is pressed again, then only one is sent", async () => {
    await show();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");
    const release = hold("updateBusinessDetails");
    const button = inRow("Name", "Save");

    await press(button);
    await press(button);
    const sent = patches().length;
    await release();

    expect(sent).toBe(1);
    expect(patches()).toHaveLength(1);
    expect(says("Name")).toContain("Bright Home Locks");
  });

  it("Given an empty name, when Save is pressed, then the line shows under the field and nothing is sent", async () => {
    await show();
    await edit("Name");
    await type(field("Name"), "  ");

    await save("Name");

    expect(lineUnder(field("Name"))).not.toBe("");
    expect(isOpen("Name")).toBe(true);
    expect(writes()).toEqual([]);
  });

  it("Given the API answers 400 for the open field, then its line shows under the field and the row stays open with the typed value", async () => {
    world.failing.updateBusinessDetails = failed("validation_failed", 400, [
      { path: "name", message: "Use 1 to 80 characters" },
    ]);
    await show();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");

    await save("Name");

    expect(patches()).toHaveLength(1);
    expect(lineUnder(field("Name"))).not.toBe("");
    expect(isOpen("Name")).toBe(true);
    expect(field("Name").value).toBe("Bright Home Locks");
  });

  it.each([
    ["a save fails", failed("database_busy", 503), "That didn't save. Try again."],
    ["there is no connection", noConnection, "Check your connection and try again."],
  ])(
    "Given %s, then the row stays open with the typed value and says so",
    async (_why, answer, line) => {
      world.failing.updateBusinessDetails = answer;
      await show();
      await edit("Name");
      await type(field("Name"), "Bright Home Locks");

      await save("Name");

      expect(isOpen("Name")).toBe(true);
      expect(field("Name").value).toBe("Bright Home Locks");
      expect(says("Name")).toContain(line);
    },
  );

  it('Given a saved phone, when it is emptied and saved, then `{ phone: null }` is sent and the row says "Not set"', async () => {
    await show();
    await edit("Phone");
    await type(field("Phone"), "");

    await save("Phone");

    expect(patches()).toEqual([patch({ phone: null })]);
    expect(says("Phone")).toContain("Not set");
    expect(inRow("Phone", "Add")).toBeDefined();
  });

  it("Given a saved name, then the reads on screen are asked again (the sidebar shows the new name)", async () => {
    await show();
    const before = sidebar();
    await edit("Name");
    await type(field("Name"), "Bright Home Locks");

    await save("Name");

    expect(before).toBe("Bright Home Services");
    expect(sidebar()).toBe("Bright Home Locks");
  });
});

describe("Address", () => {
  const PARTS = ["Street", "Unit", "City", "State", "ZIP"];
  async function openAdd() {
    world.details[A] = business({ address: null });
    await show();
    await press(inRow("Address", "Add"));
  }

  it("Given no address, when Add is pressed, then Street, Unit, City, State and ZIP show, with the line that customer emails need it", async () => {
    await openAdd();

    expect(PARTS.map((label) => field("Address", label).value)).toEqual(["", "", "", "", ""]);
    expect(says("Address")).toMatch(/customer emails?/i);
  });

  it('Given all but the unit are filled, when Save is pressed, then the whole address is sent with country "US" and the row shows it on one line', async () => {
    await openAdd();
    await type(field("Address", "Street"), "88 Oak Lawn Ave");
    await type(field("Address", "City"), "Dallas");
    await type(field("Address", "State"), "TX");
    await type(field("Address", "ZIP"), "75207");

    await save("Address");

    expect(patches()).toHaveLength(1);
    const body = patches()[0]?.body ?? {};
    const { unit, ...rest } = body.address as { unit?: string | null };
    expect(Object.keys(body)).toEqual(["address"]);
    expect(rest).toEqual({
      street: "88 Oak Lawn Ave",
      city: "Dallas",
      region: "TX",
      postalCode: "75207",
      country: "US",
    });
    expect(unit ?? "").toBe("");
    expect(isOpen("Address")).toBe(false);
    expect(says("Address")).toContain("88 Oak Lawn Ave, Dallas, TX 75207");
  });

  it('Given a saved address in another country, when the street is changed, then that country is sent, not "US"', async () => {
    const address = {
      street: "10 King St W",
      unit: "Suite 4",
      city: "Toronto",
      region: "ON",
      postalCode: "M5H 1A1",
      country: "CA",
    };
    world.details[A] = business({ address });
    await show();
    await edit("Address");
    await type(field("Address", "Street"), "12 King St W");

    await save("Address");

    expect(patches()).toEqual([patch({ address: { ...address, street: "12 King St W" } })]);
  });

  it("Given a blank street, city, state or ZIP, when Save is pressed, then each blank one has its line and nothing is sent", async () => {
    await openAdd();
    await type(field("Address", "Unit"), "Suite 4");
    await type(field("Address", "City"), "  ");

    await save("Address");

    const wrong = PARTS.filter((label) => lineUnder(field("Address", label)) !== "");
    expect(wrong).toEqual(["Street", "City", "State", "ZIP"]);
    expect(isOpen("Address")).toBe(true);
    expect(writes()).toEqual([]);
  });

  it("Given only the ZIP is blank, when Save is pressed, then only the ZIP has a line and nothing is sent", async () => {
    await show();
    await edit("Address");
    await type(field("Address", "ZIP"), "");

    await save("Address");

    const wrong = PARTS.filter((label) => lineUnder(field("Address", label)) !== "");
    expect(wrong).toEqual(["ZIP"]);
    expect(writes()).toEqual([]);
  });
});

describe("Time zone", () => {
  const US_ZONES = [
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Phoenix",
    "America/Los_Angeles",
    "America/Anchorage",
    "Pacific/Honolulu",
  ];
  const options = () => [...list("Time zone").options];

  it("Given Edit, then the seven US zones show with the saved one picked", async () => {
    await show();

    await edit("Time zone");

    expect(options().map((one) => one.value)).toEqual(US_ZONES);
    expect(list("Time zone").value).toBe("America/Chicago");
    const names = ["Eastern", "Central", "Mountain", "Arizona", "Pacific", "Alaska", "Hawaii"];
    names.forEach((name, index) => {
      expect(options()[index]?.textContent).toContain(name);
    });
  });

  it("Given a saved zone that is not one of them, then it is in the list too, picked", async () => {
    world.details[A] = business({ timeZone: "America/Halifax" });
    await show();

    await edit("Time zone");

    const values = options().map((one) => one.value);
    expect(values).toHaveLength(8);
    expect(values).toEqual(expect.arrayContaining([...US_ZONES, "America/Halifax"]));
    expect(list("Time zone").value).toBe("America/Halifax");
  });

  it("Given another zone is picked, when Save is pressed, then only `{ timeZone }` is sent and the settle-up date shown is the API's new one", async () => {
    await show();
    const before = says("Settle-up day");
    await edit("Time zone");
    await choose(list("Time zone"), "Pacific/Honolulu");
    world.nextOn = "2027-01-01";

    await save("Time zone");

    expect(patches()).toEqual([patch({ timeZone: "Pacific/Honolulu" })]);
    expect(says("Time zone")).toContain("Honolulu");
    expect(before).toContain("Fri, Dec 25");
    expect(says("Settle-up day")).toContain("Fri, Jan 1");
  });
});
