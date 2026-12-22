// Spec: agent-os/specs/2026-12-22-1300-web-new-job-fields (B366): one joining rule for both apps.
import { describe, expect, it } from "vitest";
import { addressWithNote } from "./index";

describe("addressWithNote", () => {
  it('Given a street and an apt note, when `addressWithNote` joins them, then it gives "<street> · <note>", both trimmed; a blank note gives the street alone', () => {
    const joined = addressWithNote("  412 7th Ave ", " Apt 4B  ");
    const empty = addressWithNote(" 412 7th Ave ", "");
    const spaces = addressWithNote("412 7th Ave", "   ");

    expect(joined).toBe("412 7th Ave · Apt 4B");
    expect(empty).toBe("412 7th Ave");
    expect(spaces).toBe("412 7th Ave");
  });
});
