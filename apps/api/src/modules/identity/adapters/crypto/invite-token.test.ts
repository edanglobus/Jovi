import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashInviteToken, newInviteToken } from "./invite-token";

describe("invite token", () => {
  it("given two invites, when their tokens are compared, then they are random, long and different", () => {
    const tokens = Array.from({ length: 50 }, newInviteToken);
    expect(new Set(tokens).size).toBe(50);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("given a token, when it is hashed, then the hash is its SHA-256 in hex and never the token", () => {
    const token = newInviteToken();
    const hash = hashInviteToken(token);
    expect(hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hash).not.toContain(token);
  });
});
