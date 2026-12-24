// Spec: agent-os/specs/2026-12-24-1015-web-settings-rules (B583), Red: setup asks `@jovi/shared` about the
// business name and the typed share. The mock gives a rule another answer, so a copy here would show.
// A file of its own: no other test sees the mock.
import { isBusinessName, shareOf } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callsOf,
  openStep4,
  pressContinue,
  setUp,
  tearDown,
  typeShare,
  until,
} from "../../../test/setup-pages.fake";
import { t } from "../../i18n";
// First load is slow: here, not in the first test's time (B362).
import "../../router";
import { checkBusiness } from "./business-steps";

vi.mock("@jovi/shared", async (importOriginal) => {
  const real = await importOriginal<typeof import("@jovi/shared")>();
  return {
    ...real,
    isBusinessName: vi.fn(real.isBusinessName),
    shareOf: vi.fn(real.shareOf),
  };
});
vi.setConfig({ testTimeout: 20_000 });

beforeEach(setUp);
afterEach(() => {
  tearDown();
  vi.mocked(isBusinessName).mockReset();
  vi.mocked(shareOf).mockReset();
});

describe("setup follows the shared rules", () => {
  it('Given the shared `isBusinessName` refuses a name, then setup\'s `checkBusiness` says "Use at most 80 characters."', () => {
    vi.mocked(isBusinessName).mockReturnValue(false);

    const { name } = checkBusiness({ name: "Key Pro", phone: "(512) 555-0163" });

    expect(name && t(name)).toBe("Use at most 80 characters.");
  });

  it("Given the shared `shareOf` reads a typed share another way, then setup's step 4 sends that percent", async () => {
    // The real rule refuses a word.
    vi.mocked(shareOf).mockImplementation((typed) => (typed === "half" ? 50 : 35));
    await openStep4();
    await typeShare("half");

    await pressContinue();

    await until(() =>
      expect(callsOf("setBusinessSplit").map((one) => one.body.defaultTechPercent)).toEqual([50]),
    );
  });
});
