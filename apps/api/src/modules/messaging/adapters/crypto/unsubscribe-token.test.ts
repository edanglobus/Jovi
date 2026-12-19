// B125 acceptance "Token". Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { describe, expect, it } from "vitest";
import { makeUnsubscribeToken, readUnsubscribeToken } from "../../index";
import { makeStableUnsubscribeToken } from "./unsubscribe-token";

const SECRET = "test-email-link-secret-0123456789abcdef";
const OTHER_SECRET = "other-email-link-secret-0123456789abcdef";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const base64url = (text: string) => Buffer.from(text, "utf8").toString("base64url");

/** The same token with one character swapped for another base64url character. */
function changeOne(token: string, at: number) {
  const swapped = token[at] === "A" ? "B" : "A";
  return `${token.slice(0, at)}${swapped}${token.slice(at + 1)}`;
}

describe("unsubscribe token", () => {
  it("Given a business and an email, when a token is made and read with the same secret, then it gives the same business and the email lower case and trimmed", () => {
    const token = makeUnsubscribeToken(SECRET, BUSINESS, " Dana@Example.COM ");

    const read = readUnsubscribeToken(SECRET, token);

    expect(read).toEqual({ businessId: BUSINESS, email: "dana@example.com" });
  });

  it("Given a token, when it is read, then the email does not appear in it in any form (plain, lower case, base64url)", () => {
    const email = "Dana@Example.COM";

    const token = makeUnsubscribeToken(SECRET, BUSINESS, email);

    expect(token.startsWith("v1.")).toBe(true);
    for (const form of [
      email,
      email.toLowerCase(),
      base64url(email),
      base64url(email.toLowerCase()),
      encodeURIComponent(email.toLowerCase()),
    ]) {
      expect(token.toLowerCase()).not.toContain(form.toLowerCase());
    }
  });

  it("Given a token with one character changed, when it is read, then it is null", () => {
    const token = makeUnsubscribeToken(SECRET, BUSINESS, "dana@example.com");
    // Start, middle and end of the part after "v1.": the iv, the ciphertext and the GCM tag.
    const places = [3, Math.floor(token.length / 2), token.length - 1];

    const reads = places.map((at) => readUnsubscribeToken(SECRET, changeOne(token, at)));

    expect(readUnsubscribeToken(SECRET, token)).not.toBeNull();
    expect(reads).toEqual([null, null, null]);
  });

  it("Given a token made with another secret, when it is read, then it is null", () => {
    const token = makeUnsubscribeToken(OTHER_SECRET, BUSINESS, "dana@example.com");

    const read = readUnsubscribeToken(SECRET, token);

    expect(readUnsubscribeToken(OTHER_SECRET, token)).not.toBeNull();
    expect(read).toBeNull();
  });

  it('Given "v1.", an empty string, a token without "v1." or one over 700 characters, when it is read, then it is null and nothing throws', () => {
    const good = makeUnsubscribeToken(SECRET, BUSINESS, "dana@example.com");
    const bad = [
      "v1.",
      "",
      good.slice(3),
      `v2.${good.slice(3)}`,
      `v1.${"A".repeat(701)}`,
      "v1.not base64!",
      "v1.AAAA",
    ];

    const reads = bad.map((token) => readUnsubscribeToken(SECRET, token));

    expect(readUnsubscribeToken(SECRET, good)).not.toBeNull();
    expect(reads).toEqual(bad.map(() => null));
  });

  it("Given the same business and email twice, when two tokens are made, then they differ and both read back", () => {
    const first = makeUnsubscribeToken(SECRET, BUSINESS, "dana@example.com");
    const second = makeUnsubscribeToken(SECRET, BUSINESS, "dana@example.com");

    const reads = [first, second].map((token) => readUnsubscribeToken(SECRET, token));

    expect(first).not.toBe(second);
    expect(reads).toEqual([
      { businessId: BUSINESS, email: "dana@example.com" },
      { businessId: BUSINESS, email: "dana@example.com" },
    ]);
  });
});

// B128 acceptance "Email": the token of an email sent with an idempotency key.
// Spec: agent-os/specs/2026-12-19-0026-on-the-way-email
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

describe("stable unsubscribe token", () => {
  it("Given the same business and address, when two stable unsubscribe tokens are made, then they are the same; a different address or business gives a different token, and each reads back", () => {
    const first = makeStableUnsubscribeToken(SECRET, BUSINESS, "dana@example.com");
    const again = makeStableUnsubscribeToken(SECRET, BUSINESS, " Dana@Example.COM ");
    const otherAddress = makeStableUnsubscribeToken(SECRET, BUSINESS, "sue@example.com");
    const otherBusiness = makeStableUnsubscribeToken(SECRET, OTHER_BUSINESS, "dana@example.com");

    const reads = [first, otherAddress, otherBusiness].map((token) =>
      readUnsubscribeToken(SECRET, token),
    );

    expect(again).toBe(first);
    expect(new Set([first, otherAddress, otherBusiness]).size).toBe(3);
    expect(reads).toEqual([
      { businessId: BUSINESS, email: "dana@example.com" },
      { businessId: BUSINESS, email: "sue@example.com" },
      { businessId: OTHER_BUSINESS, email: "dana@example.com" },
    ]);
  });
});
