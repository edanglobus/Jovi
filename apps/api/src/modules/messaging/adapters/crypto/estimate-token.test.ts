// B333: the estimate link token, sealed like the receipt token: {k: "estimate", b, e}, its own key.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page (Link token)
import { describe, expect, it } from "vitest";
import {
  makeEstimateToken,
  makeReceiptToken,
  makeUnsubscribeToken,
  readEstimateToken,
  readReceiptToken,
  readUnsubscribeToken,
} from "../../index";

const SECRET = "test-email-link-secret-0123456789abcdef";
const OTHER_SECRET = "other-email-link-secret-0123456789abcdef";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const ESTIMATE = "0193b6a0-7c00-7000-8000-0000000000e1";
const NEXT_VERSION = "0193b6a0-7c00-7000-8000-0000000000e2";

/** The same token with one character swapped for another base64url character. */
function changeOne(token: string, at: number) {
  return `${token.slice(0, at)}${token[at] === "A" ? "B" : "A"}${token.slice(at + 1)}`;
}

describe("estimate token", () => {
  it("Given the same business and version, when two tokens are made, then they are the same; another version or business gives another token, and each reads back", () => {
    const first = makeEstimateToken(SECRET, BUSINESS, ESTIMATE);
    const again = makeEstimateToken(SECRET, BUSINESS, ESTIMATE);
    const nextVersion = makeEstimateToken(SECRET, BUSINESS, NEXT_VERSION);
    const otherBusiness = makeEstimateToken(SECRET, OTHER_BUSINESS, ESTIMATE);

    const reads = [first, nextVersion, otherBusiness].map((t) => readEstimateToken(SECRET, t));

    expect(again).toBe(first);
    expect(new Set([first, nextVersion, otherBusiness]).size).toBe(3);
    expect(reads).toEqual([
      { businessId: BUSINESS, estimateId: ESTIMATE },
      { businessId: BUSINESS, estimateId: NEXT_VERSION },
      { businessId: OTHER_BUSINESS, estimateId: ESTIMATE },
    ]);
  });

  it("Given a changed token, another secret's, a receipt or unsubscribe token, or a malformed one, when it is read, then it is null and nothing throws", () => {
    const good = makeEstimateToken(SECRET, BUSINESS, ESTIMATE);
    const bad = [
      makeEstimateToken(OTHER_SECRET, BUSINESS, ESTIMATE),
      changeOne(good, 3),
      changeOne(good, Math.floor(good.length / 2)),
      makeReceiptToken(SECRET, BUSINESS, ESTIMATE),
      makeUnsubscribeToken(SECRET, BUSINESS, "sarah@example.com"),
      "v1.",
      "",
      "v1.not base64!",
    ];

    const reads = bad.map((token) => readEstimateToken(SECRET, token));

    expect(readEstimateToken(SECRET, good)).not.toBeNull();
    expect(reads).toEqual(bad.map(() => null));
  });

  it("Given an estimate token, when it is read as a receipt or unsubscribe token, then it is null, and neither id shows in it", () => {
    const token = makeEstimateToken(SECRET, BUSINESS, ESTIMATE);

    const reads = [readReceiptToken(SECRET, token), readUnsubscribeToken(SECRET, token)];

    expect(reads).toEqual([null, null]);
    for (const id of [BUSINESS, ESTIMATE]) {
      expect(token).not.toContain(id);
      expect(token).not.toContain(id.replaceAll("-", ""));
    }
  });
});
