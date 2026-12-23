// Spec: agent-os/specs/2026-12-19-1130-web-setup-job-types (B285). Setup step 2's plain steps:
// row checks, changed fields, save order and how a failed write becomes a line.
import { JOB_TYPE_NAME_MAX, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  changesOf,
  checkRows,
  failureOf,
  type JobTypeRow,
  type RowText,
  saveOrder,
} from "./job-types-steps";

const savedRow = (key: string, typed: Partial<RowText> = {}): JobTypeRow => ({
  key,
  typed: { name: "Lockout", min: "95", max: "150", share: "", ...typed },
  saved: {
    id: key,
    name: "Lockout",
    priceMinCents: 9500,
    priceMaxCents: 15000,
    techPercent: null,
  },
  addKey: "",
});

const newRow = (key: string, typed: Partial<RowText> = {}): JobTypeRow => ({
  key,
  typed: { name: "", min: "", max: "", share: "", ...typed },
  saved: null,
  addKey: `add-${key}`,
});

const failed = (status: number, code: string, paths: string[] = []) => ({
  ok: false as const,
  status,
  error: {
    code,
    message: "No",
    ...(paths.length > 0 && { details: paths.map((path) => ({ path, message: "bad" })) }),
  },
});

describe("checkRows", () => {
  it("gives no lines for good rows and skips a blank new row", () => {
    expect(checkRows([savedRow("a"), newRow("b")])).toEqual({});
  });

  it("gives every wrong row its line at once", () => {
    const lines = checkRows([
      savedRow("a", { name: "  " }),
      savedRow("b", { min: "abc" }),
      savedRow("c", { max: String(MAX_QUOTED_PRICE_CENTS / 100 + 1) }),
      savedRow("d", { min: "200", max: "100" }),
      newRow("e", { min: "10" }),
    ]);
    expect(lines).toEqual({
      a: { name: "jobType.nameMissing" },
      b: { price: "jobType.priceInvalid" },
      c: { price: "jobType.priceTooHigh" },
      d: { price: "jobType.minAboveMax" },
      e: { name: "jobType.nameMissing" },
    });
  });

  it("counts the name as the API does (UTF-16 units, after trim)", () => {
    expect(JOB_TYPE_NAME_MAX).toBe(60);
    const atMax = "a".repeat(JOB_TYPE_NAME_MAX);
    expect(checkRows([savedRow("a", { name: ` ${atMax} ` })])).toEqual({});
    expect(checkRows([savedRow("a", { name: `${atMax}b` })])).toEqual({
      a: { name: "jobType.nameTooLong" },
    });
    // 30 emoji are 30 code points but 60 units: fits; 31 do not.
    expect(checkRows([savedRow("a", { name: "🔑".repeat(30) })])).toEqual({});
    expect(checkRows([savedRow("a", { name: "🔑".repeat(31) })])).toEqual({
      a: { name: "jobType.nameTooLong" },
    });
  });
});

describe("changesOf", () => {
  it("gives only the changed fields of a saved row, prices in cents, blank as null", () => {
    expect(changesOf(savedRow("a"))).toEqual({});
    expect(changesOf(savedRow("a", { name: " Lockout 2 ", min: "", max: "150.50" }))).toEqual({
      name: "Lockout 2",
      priceMinCents: null,
      priceMaxCents: 15050,
    });
  });

  it("gives every field of a new row", () => {
    expect(changesOf(newRow("a", { name: "Rekey", min: "80", max: "120" }))).toEqual({
      name: "Rekey",
      priceMinCents: 8000,
      priceMaxCents: 12000,
    });
  });
});

describe("saveOrder", () => {
  it("sends changed rows in table order, then new rows, and skips the rest", () => {
    const rows = [
      newRow("n1", { name: "Rekey" }),
      savedRow("a"),
      savedRow("b", { name: "Car lockout" }),
      newRow("blank"),
      savedRow("c", { max: "" }),
    ];
    expect(saveOrder(rows).map((row) => row.key)).toEqual(["b", "c", "n1"]);
  });
});

describe("failureOf", () => {
  it("puts a taken name on the row", () => {
    expect(failureOf(failed(409, "job_type_name_taken"), "a")).toEqual({
      kind: "lines",
      lines: { a: { name: "setUpJobTypes.nameTaken" } },
    });
  });

  it("puts a 400 on a row field as that row's line", () => {
    expect(failureOf(failed(400, "invalid_input", ["priceMinCents"]), "a")).toEqual({
      kind: "lines",
      lines: { a: { price: "jobType.minAboveMax" } },
    });
    expect(failureOf(failed(400, "invalid_input", ["priceMaxCents"]), "a")).toEqual({
      kind: "lines",
      lines: { a: { price: "jobType.priceTooHigh" } },
    });
    expect(failureOf(failed(400, "invalid_input", ["name", "priceMaxCents"]), "a")).toEqual({
      kind: "lines",
      lines: { a: { name: "jobType.nameTooLong", price: "jobType.priceTooHigh" } },
    });
  });

  it("gives the full line for job_types_full", () => {
    expect(failureOf(failed(409, "job_types_full"), "a")).toEqual({
      kind: "error",
      error: "setUpJobTypes.full",
    });
  });

  it("gives the retry line for anything else, a 400 on another field too", () => {
    for (const answer of [
      failed(400, "invalid_input", ["businessId"]),
      failed(400, "invalid_input"),
      failed(403, "forbidden"),
      failed(404, "not_found"),
      failed(503, "unavailable"),
    ]) {
      expect(failureOf(answer, "a")).toEqual({ kind: "error", error: "setUpJobTypes.failed" });
    }
  });
});
