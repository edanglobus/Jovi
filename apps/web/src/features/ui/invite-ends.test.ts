// Spec: agent-os/specs/2026-12-24-0731-web-invite-rules (B554), Pins: what a failed resend or cancel
// says, code by code. No network.
import { describe, expect, it } from "vitest";
import { inviteGoneText, resendEndText } from "./invite";

const NO_ACCESS = "The owner manages the team";
const JOINED = "Luis already joined.";
const GONE = "This invite is no longer there.";
const UNSURE =
  "We got no answer, so the old link may not work. Check the waiting list in Team and send it again there.";

const RESEND_ENDS = {
  already_member: null,
  rate_limited: null,
  validation_failed: null,
  forbidden: NO_ACCESS,
  permission_denied: NO_ACCESS,
  no_business: NO_ACCESS,
  invite_used: JOINED,
  not_found: GONE,
  service_unavailable: UNSURE,
  internal_error: UNSURE,
  a_new_code: UNSURE,
};
const CODES = Object.keys(RESEND_ENDS);

describe("a failed resend or cancel", () => {
  it('Given a resend fails with `already_member`, `rate_limited` or `validation_failed`, then `resendEndText` is null; with `forbidden`, `permission_denied` or `no_business`, "The owner manages the team"; with `invite_used`, "Luis already joined."; with `not_found`, "This invite is no longer there."; with any other code, the line that sends to the waiting list', () => {
    const lines = CODES.map((code) => [code, resendEndText(code, "Luis")]);

    expect(Object.fromEntries(lines)).toEqual(RESEND_ENDS);
  });

  it("Given a cancel fails, then only `invite_used` and `not_found` say that the invite is gone", () => {
    const lines = CODES.map((code) => [code, inviteGoneText(code, "Luis")] as const);

    expect(lines.filter(([, line]) => line !== null)).toEqual([
      ["invite_used", JOINED],
      ["not_found", GONE],
    ]);
  });
});
