// The job type checks that setup and Settings, Job types share (B475), moved down from
// setup/job-types-steps.ts with their words (`jobType.*`).
// Spec: agent-os/specs/2026-12-23-0018-web-settings-job-types (shape, The other job types screen).
import { JOB_TYPE_NAME_MAX, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  ADDED_ICON,
  ADDED_MINUTES,
  nameLine,
  percentOfText,
  percentText,
  priceLine,
} from "./job-type";

describe("job type checks", () => {
  it("counts the name as the API does (UTF-16 units, after trim)", () => {
    const atMax = "a".repeat(JOB_TYPE_NAME_MAX);

    const lines = ["  ", ` ${atMax} `, `${atMax}b`, "🔑".repeat(30), "🔑".repeat(31)].map(nameLine);

    expect(lines).toEqual([
      "jobType.nameMissing",
      undefined,
      "jobType.nameTooLong",
      undefined,
      "jobType.nameTooLong",
    ]);
  });

  it("gives a wrong, too high or upside down price range its line", () => {
    const tooHigh = String(MAX_QUOTED_PRICE_CENTS / 100 + 1);

    const lines = [
      { min: "", max: "" },
      { min: "95", max: "150.50" },
      { min: "abc", max: "" },
      { min: "", max: tooHigh },
      { min: "200", max: "100" },
    ].map(priceLine);

    expect(lines).toEqual([
      undefined,
      undefined,
      "jobType.priceInvalid",
      "jobType.priceTooHigh",
      "jobType.minAboveMax",
    ]);
  });

  it("reads a typed percent, and shows a saved one", () => {
    const read = ["", "40", " 40% ", "0", "100", "101", "37.5", "-1", "%"].map(percentOfText);

    expect(read).toEqual([null, 40, 40, 0, 100, undefined, undefined, undefined, undefined]);
    expect([percentText(null), percentText(0)]).toEqual(["", "0%"]);
  });

  it("gives an added job type the wrench icon and 60 minutes", () => {
    const added = [ADDED_ICON, ADDED_MINUTES];

    expect(added).toEqual(["wrench", 60]);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("the text of a job type name", () => {
  it("Given a name of control characters only, when it is typed, then it counts as missing", () => {
    const lines = ["\u0000", "\u0007 \u009f", "\ud83d"].map(nameLine);

    expect(lines).toEqual(["jobType.nameMissing", "jobType.nameMissing", "jobType.nameMissing"]);
  });
});
