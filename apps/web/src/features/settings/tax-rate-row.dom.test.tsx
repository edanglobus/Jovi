// The Tax rate row of Settings, Business (B487). Spec: agent-os/specs/2026-12-24-0350-saved-tax-rate
// Assumed markup: test/settings-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  business,
  callsOf,
  edit,
  failed,
  field,
  inRow,
  isOpen,
  lineUnder,
  lists,
  open,
  press,
  save,
  says,
  setUp,
  tearDown,
  type,
  world,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const ROW = "Tax rate";
const KEEPER = "Who keeps the tax";
const WRONG = "Use 0 to 100, like 8.25";
const patches = () => callsOf("updateBusinessDetails");
const sent = (taxBasisPoints: number | null) => ({
  params: { businessId: A },
  body: { taxBasisPoints },
});

async function withRate(taxBasisPoints?: number) {
  if (taxBasisPoints !== undefined) world.details[A] = business({ taxBasisPoints });
  await open(pages);
}

beforeEach(setUp);
afterEach(tearDown);

describe("Tax rate row (B487)", () => {
  it('Given no rate, when Settings, Business shows, then a Tax card has a Tax rate row that says "Not set" with Add', async () => {
    await withRate();

    const card = lists().find(([heading]) => heading === "Tax");

    expect(card?.[1]).toEqual([ROW, KEEPER]);
    expect(says(ROW)).toContain("Not set");
    expect(inRow(ROW, "Add")).toBeDefined();
    expect(inRow(ROW, "Edit")).toBeUndefined();
  });

  it('Given a rate of 825, when the page shows, then the row says "8.25%" and that it is filled in on new jobs and estimates', async () => {
    await withRate(825);

    const row = says(ROW);

    expect(row).toContain("8.25%");
    expect(row).toContain("Filled in on new jobs and estimates. You can change it on each one.");
    expect(inRow(ROW, "Edit")).toBeDefined();
  });

  it('Given the row is open, when "7.5" or "7.5%" is saved, then one PATCH sends only `{ taxBasisPoints: 750 }`, and the row closes and shows "7.5%"', async () => {
    for (const typed of ["7.5", "7.5%"]) {
      tearDown();
      setUp();
      await withRate();
      await press(inRow(ROW, "Add"));
      expect(says(ROW)).toContain(
        "Jobs, estimates and invoices you already made stay as they are.",
      );
      await type(field(ROW), typed);

      await save(ROW);

      expect(patches()).toEqual([sent(750)]);
      expect(isOpen(ROW)).toBe(false);
      expect(says(ROW)).toContain("7.5%");
    }
  });

  it('Given a saved rate, when the field is emptied, or only "%" is left, and saved, then the PATCH sends null and the row says "Not set"', async () => {
    for (const typed of ["", "%"]) {
      tearDown();
      setUp();
      await withRate(825);
      await edit(ROW);
      await type(field(ROW), typed);

      await save(ROW);

      expect(patches()).toEqual([sent(null)]);
      expect(isOpen(ROW)).toBe(false);
      expect(says(ROW)).toContain("Not set");
    }
  });

  it('Given no rate, when "0" is saved, then the PATCH sends 0 and the row says "0%"', async () => {
    await withRate();
    await press(inRow(ROW, "Add"));
    await type(field(ROW), "0");

    await save(ROW);

    expect(patches()).toEqual([sent(0)]);
    expect(says(ROW)).toContain("0%");
    expect(says(ROW)).not.toContain("Not set");
  });

  it('Given "101", "8.255" or "abc", when Save is pressed, then nothing is sent and the field says "Use 0 to 100, like 8.25"', async () => {
    await withRate(825);
    await edit(ROW);

    for (const typed of ["101", "8.255", "abc"]) {
      await type(field(ROW), typed);

      await save(ROW);

      expect(patches()).toEqual([]);
      expect(lineUnder(field(ROW))).toBe(WRONG);
    }
  });

  it("Given the API refuses `taxBasisPoints`, when the save answers, then the same line shows under the field and the typed text stays", async () => {
    await withRate();
    world.failing.updateBusinessDetails = failed("validation_failed", 400, [
      { path: "taxBasisPoints", message: "Too big" },
    ]);
    await press(inRow(ROW, "Add"));
    await type(field(ROW), "9.5");

    await save(ROW);

    expect(patches()).toEqual([sent(950)]);
    expect(lineUnder(field(ROW))).toBe(WRONG);
    expect(field(ROW).value).toBe("9.5");
    expect(isOpen(ROW)).toBe(true);
  });

  it('Given a saved rate of 825, when "8.25" is typed over "8.25%" and Save is pressed, then nothing is sent and the row closes', async () => {
    await withRate(825);
    await edit(ROW);
    expect(field(ROW).value).toBe("8.25%");
    await type(field(ROW), "8.25");

    await save(ROW);

    expect(patches()).toEqual([]);
    expect(isOpen(ROW)).toBe(false);
  });
});
