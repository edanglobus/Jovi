// Spec: agent-os/specs/2026-12-24-1015-web-settings-rules (B583), Pins: setup's step 2 needs a US phone
// (Settings lets it be blank) and has its own two lines for a name.
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { type BusinessForm, checkBusiness } from "./business-steps";

const RIGHT: BusinessForm = { name: "Key Pro", phone: "(512) 555-0163" };

function linesOf(form: Partial<BusinessForm>) {
  const { name, phone } = checkBusiness({ ...RIGHT, ...form });
  return { name: name && t(name), phone: phone && t(phone) };
}

describe("setup's step 2", () => {
  it.each(["", "  ", "+44 20 7946 0958"])(
    'Given setup\'s step 2 with a blank phone or one outside the US ("%s"), then `checkBusiness` still says "Enter the business\'s 10-digit US phone."',
    (phone) => {
      const lines = linesOf({ phone });

      expect(lines).toEqual({
        name: undefined,
        phone: "Enter the business's 10-digit US phone.",
      });
    },
  );

  it.each([
    ["a blank name", "  ", "Enter the business name."],
    ["81 letters", "a".repeat(81), "Use at most 80 characters."],
    ["80 letters", "a".repeat(80), undefined],
    ["80 emoji", "\u{1F511}".repeat(80), undefined],
  ])("Given setup's step 2 with %s, then its line is right", (_what, name, line) => {
    const lines = linesOf({ name });

    expect(lines).toEqual({ name: line, phone: undefined });
  });
});
