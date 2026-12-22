import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summarizeLcp } from "./lcp.mjs";

describe("LCP summary", () => {
  it("given 5 LCP readings, when they are summed up, then the answer is the median, min and max in whole ms and the count", () => {
    const readings = [1520.4, 1310.7, 1899.2, 1444.6, 1601.1];

    const summary = summarizeLcp(readings);

    assert.deepEqual(summary, { median: 1520, min: 1311, max: 1899, count: 5 });
  });

  it("given fewer than 3 readings (a load failed or showed no LCP entry), when they are summed up, then it fails instead of giving a number", () => {
    const readings = [1520.4, null, 1310.7];

    assert.throws(() => summarizeLcp(readings), /3/);
    assert.throws(() => summarizeLcp([]), /3/);
  });
});
