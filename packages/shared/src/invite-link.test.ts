// Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone (Invite link). One function builds the
// join link and one reads it, so the web invite dialog and the phone join sheet share the format.
// The token sits after `#`, so it is never in a path or query that servers log (B130).
import { describe, expect, it } from "vitest";
import { inviteLink, inviteTokenFrom } from "./index";

const TOKEN = "k7Qx9_abc-123k7Qx9_abc-123k7Qx9_abc-123abcd";

describe("inviteLink", () => {
  it("Given an invite token, when `inviteLink` builds the link, then it is `jovi://join#t=<token>` with the token URL-encoded after `#` and not in the path or query", () => {
    const odd = "a+b/c=d&e f";

    const built = inviteLink(TOKEN);
    const encoded = inviteLink(odd);

    expect(built).toBe(`jovi://join#t=${TOKEN}`);
    expect(encoded).toBe("jovi://join#t=a%2Bb%2Fc%3Dd%26e%20f");
    const url = new URL(encoded);
    expect(url.search).toBe("");
    expect(url.pathname).not.toContain("a%2Bb");
    expect(url.hash).toBe("#t=a%2Bb%2Fc%3Dd%26e%20f");
  });
});

describe("inviteTokenFrom", () => {
  it("Given a link built by `inviteLink`, when `inviteTokenFrom` reads it, then it gives the same token; given any other URL, it gives null", () => {
    const odd = "a+b/c=d&e f";
    const others = [
      `jovi://join?token=${TOKEN}`,
      `jovi://jobs#t=${TOKEN}`,
      `https://join#t=${TOKEN}`,
      "jovi://join",
      "jovi://join#t=",
      "jovi://join#x=abc",
      "not a url",
      "",
    ];

    const same = inviteTokenFrom(inviteLink(TOKEN));
    const sameOdd = inviteTokenFrom(inviteLink(odd));
    const read = others.map((url) => inviteTokenFrom(url));

    expect(same).toBe(TOKEN);
    expect(sameOdd).toBe(odd);
    expect(read).toEqual(others.map(() => null));
  });
});
