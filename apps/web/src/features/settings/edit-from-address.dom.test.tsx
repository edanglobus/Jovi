// `/settings?edit=<row>` (B472): setup's Ready opens the right row of Settings, Business. Spec:
// agent-os/specs/2026-12-23-1430-web-setup-last-steps (Settings). Assumed markup: test/settings-page.fake.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancel, isOpen, open, setUp, tearDown, writes } from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const ROWS = [
  "Name",
  "Phone",
  "Address",
  "Google reviews",
  "Tech share",
  "Settle-up day",
  "Time zone",
];
const openRows = () => ROWS.filter(isOpen);

beforeEach(setUp);
afterEach(tearDown);

describe("a row from the address", () => {
  it.each([
    ["share", "Tech share"],
    ["name", "Name"],
    ["settleUp", "Settle-up day"],
  ])("Given `/settings?edit=%s`, then only that row is open", async (key, title) => {
    await open(pages, `/settings?edit=${key}`);

    expect(openRows()).toEqual([title]);
    expect(writes()).toEqual([]);
  });

  it("Given a row opened from the address, when Cancel is pressed, then it closes and stays closed", async () => {
    await open(pages, "/settings?edit=share");

    await cancel("Tech share");

    expect(openRows()).toEqual([]);
  });

  it.each(["nothing", "toString", "7"])(
    "Given `/settings?edit=%s`, an unknown name, then no row is open",
    async (key) => {
      await open(pages, `/settings?edit=${key}`);

      expect(openRows()).toEqual([]);
    },
  );
});
