import type { FieldDefinition } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { customFieldProblems } from "./custom-fields";

const fields: FieldDefinition[] = [
  { key: "car_make", label: "Car make", type: "text", required: true },
  { key: "car_year", label: "Car year", type: "number", required: false },
  { key: "has_key", label: "Has a key", type: "boolean", required: false },
  { key: "lock", label: "Lock", type: "select", required: false, options: ["deadbolt", "knob"] },
];

describe("customFieldProblems", () => {
  it("given a job type with a required field, when the field is missing or blank, then it is marked required at customFields.<key>", () => {
    expect(customFieldProblems(fields, {})).toEqual([
      { path: "customFields.car_make", message: "Required" },
    ]);
    expect(customFieldProblems(fields, { car_make: "  " })).toEqual([
      { path: "customFields.car_make", message: "Required" },
    ]);
  });

  it("given a job type with an optional field, when it is missing, then the job is valid", () => {
    expect(customFieldProblems(fields, { car_make: "Honda" })).toEqual([]);
  });

  it("given a number field, when the value is text, then it is marked as the wrong type", () => {
    expect(
      customFieldProblems(fields, { car_make: "Honda", car_year: "2019", has_key: 1 }),
    ).toEqual([
      { path: "customFields.car_year", message: "Must be a number" },
      { path: "customFields.has_key", message: "Must be yes or no" },
    ]);
  });

  it("given a select field, when the value is not one of its options, then it is marked", () => {
    expect(customFieldProblems(fields, { car_make: "Honda", lock: "padlock" })).toEqual([
      { path: "customFields.lock", message: "Pick one of: deadbolt, knob" },
    ]);
    expect(customFieldProblems(fields, { car_make: "Honda", lock: "knob" })).toEqual([]);
  });

  it("given a key the job type does not have, when it is sent, then it is marked unknown", () => {
    expect(customFieldProblems(fields, { car_make: "Honda", color: "red" })).toEqual([
      { path: "customFields.color", message: "This job type has no such field" },
    ]);
  });
});
