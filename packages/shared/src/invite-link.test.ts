// Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone (Invite link). One function builds the
// join link and one reads it, so the web invite dialog and the phone join sheet share the format.
// The token sits after `#`, so it is never in a path or query that servers log (B130).
import { describe, expect, it } from "vitest";
import { inviteLink, inviteTokenFrom, inviteTokenIn, inviteWebLink } from "./index";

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

// B477, spec agent-os/specs/2026-12-22-2345-invite-channels: chat and mail apps may not make a
// custom scheme tappable, so what an owner sends is an https page.
describe("inviteWebLink", () => {
  it("Given the web address and a token, when the link is built, then it is `<web address>/join#t=<token>`, with the token only after `#`", () => {
    const built = inviteWebLink("https://app.example.com", TOKEN);
    const slash = inviteWebLink("https://app.example.com/", "a+b&c");

    expect(built).toBe(`https://app.example.com/join#t=${TOKEN}`);
    expect(slash).toBe("https://app.example.com/join#t=a%2Bb%26c");
  });

  it("Given an https join link, when `inviteTokenFrom` reads it, then it gives the token; given another page, http or two values, it gives null", () => {
    const read = inviteTokenFrom(inviteWebLink("https://app.example.com", "a+b&c"));
    const others = [
      `http://app.example.com/join#t=${TOKEN}`,
      `https://app.example.com/jobs#t=${TOKEN}`,
      `https://app.example.com/join/x#t=${TOKEN}`,
      `https://app.example.com/join?t=${TOKEN}`,
      `https://app.example.com/join#t=${TOKEN}&x=1`,
    ].map((url) => inviteTokenFrom(url));

    expect(read).toBe("a+b&c");
    expect(others).toEqual([null, null, null, null, null]);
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

// Spec: agent-os/specs/2026-12-25-1950-invite-link-opens
describe("inviteTokenIn", () => {
  it("Given a pasted link or the whole message around it, when it is read, then it gives the token; given other text, then null", () => {
    const link = inviteWebLink("https://app.example.com", TOKEN);

    const read = [
      link,
      `  ${link}\n`,
      `Bright Home invited you to join the team on Servlex: ${link}.`,
      inviteLink(TOKEN),
    ].map(inviteTokenIn);

    expect(read).toEqual([TOKEN, TOKEN, TOKEN, TOKEN]);
    expect(["", "hello", TOKEN, "https://app.example.com/jobs"].map(inviteTokenIn)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});
