import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashLinkToken, newLinkToken } from "./link-token";

describe("link token", () => {
  it("given two links, when their tokens are compared, then they are random, long and different", () => {
    const tokens = Array.from({ length: 50 }, newLinkToken);
    expect(new Set(tokens).size).toBe(50);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("given a token, when it is hashed, then the hash is its SHA-256 in hex", () => {
    const token = newLinkToken();
    const hash = hashLinkToken(token);
    expect(hash).toBe(createHash("sha256").update(token).digest("hex"));
  });
});
