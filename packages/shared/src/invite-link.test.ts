// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (Invite link). One function builds the
// join link, so the web invite dialog and the phone join sheet (B38) read the same format.
// Default `jovi://join?token=<token>` (issue #351 point 2).
import { describe, expect, it } from "vitest";
import { inviteLink } from "./index";

describe("inviteLink", () => {
  it("Given a token, when `inviteLink` builds the link, then it is `jovi://join?token=<token>` with the token URL-encoded", () => {
    const plain = "k7Qx9_abc-123";
    const odd = "a+b/c=d&e f";

    const built = inviteLink(plain);
    const encoded = inviteLink(odd);

    expect(built).toBe("jovi://join?token=k7Qx9_abc-123");
    expect(encoded).toBe("jovi://join?token=a%2Bb%2Fc%3Dd%26e%20f");
    expect(new URL(encoded).searchParams.get("token")).toBe(odd);
  });
});
