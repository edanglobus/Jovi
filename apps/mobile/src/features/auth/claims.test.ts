// Spec: agent-os/specs/2026-12-14-1150-create-job-screen ("Which business" decision)
import { describe, expect, it } from "vitest";
import { businessesFromToken } from "./claims";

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
