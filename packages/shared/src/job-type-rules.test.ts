// The job type checks that the web's setup and Settings (B475) and the phone's Job types (B582) share. They
// answer short codes; each app has its own words for them. Moved down from the web's features/ui.
// Spec: agent-os/specs/2026-12-23-0018-web-settings-job-types (shape, The other job types screen);
// agent-os/specs/2026-12-26-1635-phone-job-types-edit, "Shared rules".
import { describe, expect, it } from "vitest";
import {
  ADDED_ICON,
  ADDED_MINUTES,
  JOB_TYPE_NAME_MAX,
  type JobType,
  linesOf,
  MAX_QUOTED_PRICE_CENTS,
  nameLine,
  percentOfText,
  percentText,
  priceLine,
  priceText,
  typedOf,
} from "./index";

describe("job type checks", () => {
  it("counts the name as the API does (UTF-16 units, after trim)", () => {
    const atMax = "a".repeat(JOB_TYPE_NAME_MAX);

    const lines = ["  ", ` ${atMax} `, `${atMax}b`, "🔑".repeat(30), "🔑".repeat(31)].map(nameLine);

    expect(lines).toEqual(["nameMissing", undefined, "nameTooLong", undefined, "nameTooLong"]);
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

    expect(lines).toEqual([undefined, undefined, "priceInvalid", "priceTooHigh", "minAboveMax"]);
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

    expect(lines).toEqual(["nameMissing", "nameMissing", "nameMissing"]);
  });
});

describe("what is typed about a job type (B582)", () => {
  const typed = { name: "Rekey", min: "95", max: "150", isOwnShare: false, percent: "" };
  const saved: JobType = {
    id: "0193b6a0-7c00-7000-8000-0000000000c1",
    key: "rekey",
    name: "Rekey",
    icon: "key",
    durationMinutes: 30,
    priceMinCents: 9_500,
    priceMaxCents: null,
    fields: [],
  };

  it.each([
    ["an empty name", { name: " " }, { name: "nameMissing" }],
    ["a name over 60 characters", { name: "a".repeat(61) }, { name: "nameTooLong" }],
    ["a price that is not money", { min: "abc" }, { price: "priceInvalid" }],
    ["a price over the limit", { max: "999999999" }, { price: "priceTooHigh" }],
    ["from above to", { min: "200" }, { price: "minAboveMax" }],
    [
      "an own share that is no percent",
      { isOwnShare: true, percent: "37.5" },
      { percent: "percentWrong" },
    ],
    ["a percent that is not used", { percent: "37.5" }, {}],
    ["blank prices", { min: "", max: "" }, {}],
  ])(
    "Given an empty name, one over 60 characters, a price that is not money, one over the limit, or from above to, then the check answers its code; blank prices are fine (%s)",
    (_what, change, codes) => {
      const lines = linesOf({ ...typed, ...change });

      expect(lines).toEqual(codes);
    },
  );

  it("Given a saved job type, then its fields start from what is saved; a new one starts empty", () => {
    const edited = typedOf({ jobType: saved, percent: 0 });
    const added = typedOf({ jobType: null, percent: null });

    expect(edited).toEqual({
      name: "Rekey",
      min: "$95",
      max: "",
      questions: [],
      isOwnShare: true,
      percent: "0%",
    });
    expect(added).toEqual({
      name: "",
      min: "",
      max: "",
      questions: [],
      isOwnShare: false,
      percent: "",
    });
    expect([priceText(180_000), priceText(9_550), priceText(null)]).toEqual([
      "$1,800",
      "$95.50",
      "",
    ]);
  });
});
