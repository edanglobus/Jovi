// The Who keeps the tax row of Settings, Business (B719). Spec: agent-os/specs/2026-12-26-0900-tax-on-top
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  business,
  callsOf,
  choose,
  edit,
  isOpen,
  list,
  open,
  save,
  says,
  setUp,
  tearDown,
  world,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const ROW = "Who keeps the tax";
const patches = () => callsOf("updateBusinessDetails");

beforeEach(setUp);
afterEach(tearDown);

describe("Who keeps the tax (B719)", () => {
  it("Given a business that never chose, or an older API, then the row says the business keeps all of it", async () => {
    await open(pages);

    expect(says(ROW)).toContain("The business keeps all of it");
    expect(says(ROW)).toContain("The tech's share is only of the price.");
  });

  it("Given the row is open, when Split it like the price is picked and saved, then one PATCH sends only `techSharesTax`, and it says it counts from now on", async () => {
    await open(pages);
    await edit(ROW);
    expect(says(ROW)).toContain("Counts for jobs closed from now on.");
    await choose(list(ROW), "true");

    await save(ROW);

    expect(patches()).toEqual([{ params: { businessId: A }, body: { techSharesTax: true } }]);
    expect(isOpen(ROW)).toBe(false);
    expect(says(ROW)).toContain("Split it like the price");
  });

  it("Given a business that splits it, when the other choice is saved, then false is sent", async () => {
    world.details[A] = business({ techSharesTax: true });
    await open(pages);
    await edit(ROW);
    await choose(list(ROW), "false");

    await save(ROW);

    expect(patches().map((one) => one.body)).toEqual([{ techSharesTax: false }]);
  });
});
