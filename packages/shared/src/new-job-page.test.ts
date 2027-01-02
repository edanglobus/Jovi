// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import { describe, expect, it } from "vitest";
import {
  carWords,
  jobTypesOnPage,
  listPriceCents,
  missingDigits,
  questionParts,
  sourceOf,
  withNoAnswers,
} from "./new-job-page";
import { type FieldDefinition, tradePacks } from "./trade-packs";

const types = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `t${index}` }));
const ids = (all: readonly { id: string }[]) => all.map(({ id }) => id);
const field = (key: string, type: FieldDefinition["type"], required = false): FieldDefinition => ({
  key,
  label: key,
  type,
  required,
});

describe("the job types on the page", () => {
  it("Given eight, then five and More; given six, then all of them", () => {
    expect(ids(jobTypesOnPage(types(8), null).shown)).toEqual(["t0", "t1", "t2", "t3", "t4"]);
    expect(jobTypesOnPage(types(8), null).hasMore).toBe(true);
    expect(jobTypesOnPage(types(6), null)).toEqual({ shown: types(6), hasMore: false });
  });
  it("Given one picked from More, then it stands first and there are still five", () => {
    expect(ids(jobTypesOnPage(types(8), "t7").shown)).toEqual(["t7", "t0", "t1", "t2", "t3"]);
    expect(ids(jobTypesOnPage(types(8), "t1").shown)).toEqual(["t0", "t1", "t2", "t3", "t4"]);
  });
});

it("Given half a US number, then how many digits it still needs", () => {
  const all = ["202-555-01", "1 202-555-01", "202-555-0177", "+44 20", "", "202-555-01777"];
  expect(all.map(missingDigits)).toEqual([2, 2, null, null, null, null]);
});

describe("the questions", () => {
  it("Given a locksmith's car key, then the car is one row; given a rekey, then there is none", () => {
    const { jobTypes } = tradePacks.locksmith;
    const partsOf = (key: string) =>
      questionParts(jobTypes.find((type) => type.key === key)?.fields ?? []);
    expect(partsOf("car_key").car.map(({ part }) => part)).toEqual(["make", "model", "year"]);
    expect(partsOf("car_key").others).toEqual([]);
    expect(partsOf("rekey").car).toEqual([]);
    expect(partsOf("rekey").others.map(({ key }) => key)).toEqual(["lock_count"]);
  });
  it("Given a make with no model, then it is a question like the others", () => {
    const fields = [field("make", "text"), field("floor", "number")];
    expect(questionParts(fields)).toEqual({ car: [], others: fields });
  });
  it("Given what is typed of a car, then its words in order, with no gap for what is missing", () => {
    const { car } = questionParts([
      field("vehicle_year", "number"),
      field("vehicle_make", "text"),
      field("vehicle_model", "text"),
    ]);
    expect(carWords(car, { vehicle_year: "2019", vehicle_make: " Honda " })).toBe("Honda 2019");
    expect(carWords(car, {})).toBe("");
  });
  it("Given a yes or no that must be answered, then it is No until it is touched", () => {
    const fields = [field("bring", "boolean", true), field("dog", "boolean")];
    expect(withNoAnswers({ door: "Front" }, fields)).toEqual({ door: "Front", bring: false });
    expect(withNoAnswers({ bring: true }, fields)).toEqual({ bring: true });
  });
});

it("Given one price, then it is the price; given a range or none, then the owner says it", () => {
  const price = (min: number | null, max: number | null) =>
    listPriceCents({ priceMinCents: min, priceMaxCents: max });
  expect([price(20000, 20000), price(12000, 22000), price(null, null)]).toEqual([
    20000,
    null,
    null,
  ]);
  expect(listPriceCents(undefined)).toBeNull();
});

it("Given someone with past jobs, then they came back, unless the owner said otherwise", () => {
  const back = { pastJobCount: 3 };
  const nothing = { source: null, isOwnSource: false };
  expect(sourceOf(nothing, back)).toBe("repeat");
  expect(sourceOf(nothing, { pastJobCount: 0 })).toBeNull();
  expect(sourceOf(nothing, null)).toBeNull();
  expect(sourceOf({ source: "yelp", isOwnSource: true }, back)).toBe("yelp");
  expect(sourceOf({ source: null, isOwnSource: true }, back)).toBeNull();
});
