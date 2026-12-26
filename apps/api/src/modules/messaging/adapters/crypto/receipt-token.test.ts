// B126 acceptance "Email" (the stable token) and "Receipt page" (tokens we did not make).
// The receipt link token: sealed like the unsubscribe token, {k: "receipt", b, j}, its own key.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email
import { describe, expect, it } from "vitest";
import {
  makeReceiptToken,
  makeUnsubscribeToken,
  readReceiptToken,
  readUnsubscribeToken,
} from "../../index";

const SECRET = "test-email-link-secret-0123456789abcdef";
const OTHER_SECRET = "other-email-link-secret-0123456789abcdef";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";

/** The same token with one character swapped for another base64url character. */
function changeOne(token: string, at: number) {
  const swapped = token[at] === "A" ? "B" : "A";
  return `${token.slice(0, at)}${swapped}${token.slice(at + 1)}`;
}

describe("receipt token", () => {
  it("Given the same business and job, when two receipt tokens are made, then they are the same; another job or business gives another token, and each reads back", () => {
    const first = makeReceiptToken(SECRET, BUSINESS, JOB);
    const again = makeReceiptToken(SECRET, BUSINESS, JOB);
    const otherJob = makeReceiptToken(SECRET, BUSINESS, OTHER_JOB);
    const otherBusiness = makeReceiptToken(SECRET, OTHER_BUSINESS, JOB);

    const reads = [first, otherJob, otherBusiness].map((token) => readReceiptToken(SECRET, token));

    expect(again).toBe(first);
    expect(first.startsWith("v1.")).toBe(true);
    expect(new Set([first, otherJob, otherBusiness]).size).toBe(3);
    expect(reads).toEqual([
      { businessId: BUSINESS, jobId: JOB },
      { businessId: BUSINESS, jobId: OTHER_JOB },
      { businessId: OTHER_BUSINESS, jobId: JOB },
    ]);
  });

  // B717. Links mailed before it have no hash and still read.
  it("Given the hash of the address it is mailed to, then it reads back and another address gives another token", () => {
    const [one, two] = ["a1".repeat(32), "b2".repeat(32)];

    const tokens = [one, two].map((inbox) => makeReceiptToken(SECRET, BUSINESS, JOB, inbox));

    expect(tokens.map((token) => readReceiptToken(SECRET, token)?.inbox)).toEqual([one, two]);
    expect(new Set([...tokens, makeReceiptToken(SECRET, BUSINESS, JOB)]).size).toBe(3);
  });

  it("Given a token we did not make, a changed token, an unsubscribe token, or a malformed one, when it is read as a receipt token, then it is null and nothing throws", () => {
    const good = makeReceiptToken(SECRET, BUSINESS, JOB);
    const bad = [
      makeReceiptToken(OTHER_SECRET, BUSINESS, JOB),
      changeOne(good, 3),
      changeOne(good, Math.floor(good.length / 2)),
      changeOne(good, good.length - 1),
      makeUnsubscribeToken(SECRET, BUSINESS, "maria@example.com"),
      "v1.",
      "",
      "v1.not base64!",
      `v1.${"A".repeat(701)}`,
    ];

    const reads = bad.map((token) => readReceiptToken(SECRET, token));

    expect(readReceiptToken(SECRET, good)).not.toBeNull();
    expect(reads).toEqual(bad.map(() => null));
  });

  it("Given a receipt token, when it is read as an unsubscribe token, then it is null", () => {
    const token = makeReceiptToken(SECRET, BUSINESS, JOB);

    const read = readUnsubscribeToken(SECRET, token);

    expect(read).toBeNull();
  });

  it("Given a receipt token, when it is read, then neither id shows in it in plain form", () => {
    const token = makeReceiptToken(SECRET, BUSINESS, JOB);

    const shown = [BUSINESS, JOB, BUSINESS.replaceAll("-", ""), JOB.replaceAll("-", "")];

    for (const id of shown) expect(token).not.toContain(id);
  });
});
