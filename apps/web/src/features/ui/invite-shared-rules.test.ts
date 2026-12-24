// Spec: agent-os/specs/2026-12-24-0731-web-invite-rules (B554), Red: the ends of a resend come from
// `@jovi/shared`. The mock gives the shared rule another answer, so a copy here would show. A file of
// its own: no other test sees the mock.
import { type ResendEnd, resendEnd } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inviteGoneText, isRefused, resendEndText } from "./invite";

vi.mock("@jovi/shared", async (importOriginal) => {
  const real = await importOriginal<typeof import("@jovi/shared")>();
  return { ...real, resendEnd: vi.fn(real.resendEnd) };
});

afterEach(() => {
  vi.mocked(resendEnd).mockReset();
});

describe("the end of a resend", () => {
  it("Given the shared `resendEnd` answers something else for a code, then `resendEndText`, `inviteGoneText` and `isRefused` follow it", () => {
    // None of these is the real answer for its code.
    const answers: Record<string, ResendEnd | null> = {
      not_found: null,
      internal_error: "refused",
      forbidden: "used",
      rate_limited: "gone",
      invite_used: "unsure",
    };
    vi.mocked(resendEnd).mockImplementation((code) => answers[code] ?? null);
    const codes = Object.keys(answers);

    const ends = codes.map((code) => resendEndText(code, "Luis"));
    const gone = codes.map((code) => inviteGoneText(code, "Luis"));
    const refused = codes.filter((code) => isRefused(code));

    expect({ ends, gone, refused }).toEqual({
      ends: [
        null,
        "The owner manages the team",
        "Luis already joined.",
        "This invite is no longer there.",
        expect.stringContaining("Check the waiting list in Team"),
      ],
      gone: [null, null, "Luis already joined.", "This invite is no longer there.", null],
      refused: ["internal_error"],
    });
  });
});
