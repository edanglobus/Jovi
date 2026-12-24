// Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps (Step 3, jobs and prices). Step 3's plain
// steps: rows with a tick, the checks, and the save order. What a failed save says is the shared
// `features/ui/job-type-save.ts`, tested on the pages of setup and Settings.
import { JOB_TYPE_NAME_MAX, type JobType, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  checkRows,
  isOffered,
  type JobTypeRow,
  newRow,
  rowsOf,
  saveOrder,
} from "./job-types-steps";

const jobType = (key: string): JobType => ({
  id: `id-${key}`,
  key,
  name: "Lockout",
  icon: "key",
  durationMinutes: 45,
  priceMinCents: 9500,
  priceMaxCents: 15_000,
  fields: [],
});

type Parts = Partial<JobTypeRow["typed"]> & { isTicked?: boolean };
const change = (
  row: JobTypeRow,
  key: string,
  { isTicked = true, ...typed }: Parts,
): JobTypeRow => ({
  ...row,
  key,
  isTicked,
  typed: { ...row.typed, ...typed },
});
const saved = (key: string, parts: Parts = {}) => {
  const [row] = rowsOf([jobType(key)]);
  if (!row) throw new Error("rowsOf gave no row");
  return change(row, key, parts);
};
const added = (key: string, parts: Parts = {}) =>
  change(
    newRow(() => `new-${key}`),
    key,
    parts,
  );

describe("rowsOf", () => {
  it("gives a ticked row per job type, in order, with its prices in dollars and no tech share", () => {
    const rows = rowsOf([jobType("b"), { ...jobType("a"), priceMinCents: null }]);

    expect(rows.map((row) => row.isTicked)).toEqual([true, true]);
    expect(rows.map((row) => row.typed)).toEqual([
      { name: "Lockout", min: "$95", max: "$150" },
      { name: "Lockout", min: "", max: "$150" },
    ]);
  });
});

describe("checkRows", () => {
  it("gives no lines for good rows, a blank added row and an unticked row with a bad price", () => {
    const lines = checkRows([
      saved("a"),
      added("b"),
      saved("c", { min: "abc", isTicked: false }),
      added("d", { min: "abc", isTicked: false }),
    ]);

    expect(lines).toEqual({});
  });

  it("gives every wrong ticked row its line at once", () => {
    const lines = checkRows([
      saved("b", { min: "abc" }),
      saved("c", { max: String(MAX_QUOTED_PRICE_CENTS / 100 + 1) }),
      saved("d", { min: "200", max: "100" }),
      added("e", { min: "10" }),
      added("f", { name: "x".repeat(JOB_TYPE_NAME_MAX + 1) }),
    ]);

    expect(lines).toEqual({
      b: { price: "jobType.priceInvalid" },
      c: { price: "jobType.priceTooHigh" },
      d: { price: "jobType.minAboveMax" },
      e: { name: "jobType.nameMissing" },
      f: { name: "jobType.nameTooLong" },
    });
  });

  it("counts the name as the API does (UTF-16 units, after trim)", () => {
    const fits = checkRows([added("a", { name: ` ${"🔑".repeat(30)} ` })]);
    const tooLong = checkRows([added("a", { name: "🔑".repeat(31) })]);

    expect(fits).toEqual({});
    expect(tooLong).toEqual({ a: { name: "jobType.nameTooLong" } });
  });
});

describe("saveOrder", () => {
  it("gives changed prices in row order, then added rows, then unticked ones, and skips the rest", () => {
    const rows = [
      added("n1", { name: "Rekey" }),
      saved("gone", { min: "1", isTicked: false }),
      saved("same"),
      saved("b", { min: "80" }),
      added("blank"),
      added("dropped", { name: "Safe", isTicked: false }),
      saved("c", { max: "" }),
    ];

    const order = saveOrder(rows).map((row) => row.key);

    expect(order).toEqual(["b", "c", "n1", "gone"]);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("isOffered", () => {
  it("Given a ticked row whose name is control characters only, when it is checked, then it is not offered", () => {
    const offered = [added("a", { name: "\u0000\u0007" }), added("b", { name: "Safe\topening" })];

    expect(offered.map(isOffered)).toEqual([false, true]);
  });
});

describe("an added row of control characters only", () => {
  it("Given an added row of control characters only, when Continue checks and saves, then it is skipped", () => {
    const rows = [added("a", { name: "\u0000\u0007", min: "\u0000" })];

    expect(checkRows(rows)).toEqual({});
    expect(saveOrder(rows)).toEqual([]);
  });
});
