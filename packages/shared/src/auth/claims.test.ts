// Spec: agent-os/specs/2026-12-14-1150-create-job-screen ("Which business" decision)
// Spec: agent-os/specs/2026-12-19-0215-businesses-left-out (reading the claim)
import { describe, expect, it } from "vitest";
import {
  businessesFromToken,
  businessesTruncatedFromToken,
  isReadableToken,
  tokenEndsAt,
  tokenMadeAt,
} from "./claims";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
// UTF-8 bytes to base64url, like a real token (btoa alone takes only Latin-1).
const base64Url = (value: unknown) =>
  btoa(
    encodeURIComponent(JSON.stringify(value)).replace(/%([0-9A-F]{2})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    ),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const tokenWith = (payload: unknown) => `${base64Url({ alg: "ES256" })}.${base64Url(payload)}.sig`;

describe("businessesFromToken", () => {
  it("Given an access token with a businesses claim, when it is read, then the businesses and their actions come back", () => {
    const token = tokenWith({ sub: "x", businesses: { [A]: ["job.create", "nope"] } });
    expect(businessesFromToken(token)).toEqual({ [A]: ["job.create"] });
  });

  it("Given a token that is not a JWT or has no claim, when it is read, then there are no businesses", () => {
    expect(businessesFromToken("not-a-token")).toEqual({});
    expect(businessesFromToken("a.%%%.c")).toEqual({});
    expect(businessesFromToken(tokenWith({ sub: "x" }))).toEqual({});
  });

  it("Given a claim with characters outside ASCII, when it is read, then it still parses", () => {
    const token = tokenWith({ name: "Zoë ✓", businesses: { [A]: ["job.create"] } });
    expect(businessesFromToken(token)).toEqual({ [A]: ["job.create"] });
  });
});

describe("businessesTruncatedFromToken", () => {
  it("Given a token with businesses_truncated true, when the app reads it, then businessesTruncated is true", () => {
    const token = tokenWith({
      sub: "x",
      businesses: { [A]: ["job.create"] },
      businesses_truncated: true,
    });

    const truncated = businessesTruncatedFromToken(token);

    expect(truncated).toBe(true);
  });

  it('Given a token without the claim, or with a value other than true ("true", 1, false), when the app reads it, then businessesTruncated is false', () => {
    const tokens = [
      tokenWith({ sub: "x" }),
      tokenWith({ sub: "x", businesses_truncated: "true" }),
      tokenWith({ sub: "x", businesses_truncated: 1 }),
      tokenWith({ sub: "x", businesses_truncated: false }),
    ];

    const read = tokens.map(businessesTruncatedFromToken);

    expect(read).toEqual([false, false, false, false]);
  });

  it("Given a token that is not a readable JWT, when the app reads it, then businessesTruncated is false and nothing throws", () => {
    const tokens = [
      "not-a-token",
      "a.%%%.c",
      "",
      `a.${base64Url("just text")}.c`,
      `a.${base64Url(null)}.c`,
    ];

    const read = () => tokens.map(businessesTruncatedFromToken);

    expect(read).not.toThrow();
    expect(read()).toEqual([false, false, false, false, false]);
  });

  it("Given a token with businesses_truncated true, when the app reads its businesses, then it gets the same businesses as without the claim", () => {
    const businesses = { [A]: ["job.create", "job.view_all"] };
    const plain = tokenWith({ sub: "x", businesses });
    const truncated = tokenWith({ sub: "x", businesses, businesses_truncated: true });

    const read = businessesFromToken(truncated);

    expect(read).toEqual(businessesFromToken(plain));
    expect(read).toEqual({ [A]: ["job.create", "job.view_all"] });
  });

  // B275 (spec 2026-12-19-0905-web-create-account, Setup page): no business vs unreadable.
  it("Given a readable token with no business and tokens that can't be read, when the web asks if the token is readable, then only the first is", () => {
    const tokens = [
      tokenWith({ sub: "x", businesses: {} }),
      "not-a-token",
      "",
      `a.${base64Url(null)}.c`,
    ];

    const read = tokens.map(isReadableToken);

    expect(read).toEqual([true, false, false, false]);
  });
});

// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (The mark: a token refresh)
describe("tokenMadeAt and tokenEndsAt", () => {
  it("Given a token, when its time is read, then it is `iat` in ms, and null for a token that does not say", () => {
    expect(tokenMadeAt(tokenWith({ iat: 1_798_000_000 }))).toBe(1_798_000_000_000);
    expect(tokenMadeAt(tokenWith({ iat: "soon" }))).toBeNull();
    expect(tokenMadeAt("not-a-token")).toBeNull();
  });

  it("Given a token, when its end is read, then it is `exp` in ms, and null for a token that does not say", () => {
    expect(tokenEndsAt(tokenWith({ exp: 1_798_003_600 }))).toBe(1_798_003_600_000);
    expect(tokenEndsAt(tokenWith({ iat: 1_798_000_000 }))).toBeNull();
    expect(tokenEndsAt("not-a-token")).toBeNull();
  });
});
