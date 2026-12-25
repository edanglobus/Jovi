// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), "Shared with the web": the New job rules both apps use.
// Assumed door (plain values, not a draft):
//   whenChoices, todayIn(now, timeZone)
//   hasMoreValue({ price, aptNote, email, notes, durationMinutes, leadSource, urgent, customFields }, jobType)
//   hasMoreProblem(errors by path, jobType), requiredFields(jobType), optionalFields(jobType)
//   shownJobTypes(types, picked, showAll)
//   fillFromCustomer({ name, address }, customer) -> { name, address }, isLastAddress(address, customer)
//   techsOf(boardTechs, me) -> { others, freeNow }
//   offerTo({ freeTechIds?, isLater }) -> { techIds, only }, { only }, {} or null (nobody to ask)
import { describe, expect, it } from "vitest";
import {
  type CustomerLookup,
  fillFromCustomer,
  hasMoreProblem,
  hasMoreValue,
  isLastAddress,
  type JobType,
  offerTo,
  optionalFields,
  requiredFields,
  shownJobTypes,
  type TodayTech,
  techsOf,
  todayIn,
  typedFieldProblems,
  typedFieldsOf,
  typedFieldValues,
  whenChoices,
} from "./index";

const jobType = (name: string): JobType => ({
  id: name,
  key: name,
  name,
  icon: "key",
  durationMinutes: 45,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [
    { key: "unit", label: "Unit", type: "text", required: true },
    { key: "floors", label: "Floors", type: "number", required: false },
  ],
});
const lockout = jobType("lockout");
const types = (count: number) => Array.from({ length: count }, (_, i) => jobType(`type${i + 1}`));
const names = (list: readonly JobType[]) => list.map(({ name }) => name);

const nothing = {
  price: "",
  aptNote: "",
  email: "",
  notes: " ",
  durationMinutes: null,
  leadSource: null,
  urgent: false,
  customFields: {},
};

const sarah: CustomerLookup = {
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  phone: "+15122014410",
  name: "Sarah Miller",
  pastJobCount: 3,
  lastAddress: "12 Oak St, Austin, TX 78701",
  email: null,
  company: null,
  properties: [],
  lastJobAmountCents: 18000,
};

const tech = (id: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name: id,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const onAJob = { start: "2026-12-23T15:00:00.000Z" } as unknown as NonNullable<TodayTech["now"]>;

describe("New job rules both apps use", () => {
  it("Given a draft with a value in a hidden field, then that part opens by itself; given only the job type's own length, then it stays closed", () => {
    const typed = [
      { price: "150" },
      { aptNote: "4B" },
      { email: "sarah@example.com" },
      { notes: "Dog" },
      { durationMinutes: 90 },
      { leadSource: "yelp" as const },
      { urgent: true },
      { customFields: { floors: "2" } },
    ];

    const opened = typed.map((value) => hasMoreValue({ ...nothing, ...value }, lockout));

    expect(opened).toEqual(typed.map(() => true));
    expect(hasMoreValue(nothing, lockout)).toBe(false);
    expect(hasMoreValue({ ...nothing, customFields: { unit: "4B" } }, lockout)).toBe(false);
    expect(hasMoreValue(nothing, undefined)).toBe(false);
    // Sent as nothing by `oneLine`, so it is nothing here too.
    expect(hasMoreValue({ ...nothing, notes: "\u0000 \u0007" }, lockout)).toBe(false);
  });

  it("Given a problem on a hidden field, from the form or the API, then that part opens", () => {
    const hidden = [
      "quotedPriceCents",
      "durationMinutes",
      "customerEmail",
      "notes",
      "leadSource",
      "urgent",
      "customFields.floors",
    ];
    const shown = ["phone", "address", "jobTypeId", "scheduledAt", "customFields.unit"];

    const opens = (path: string) => hasMoreProblem({ [path]: "Too long" }, lockout);

    expect(hidden.filter(opens)).toEqual(hidden);
    expect(shown.filter(opens)).toEqual([]);
  });

  it("Given 7 job types, then the first 4 and More show, and More shows them all; given 5, then all show with no More; given the sixth is picked, then it shows too", () => {
    const seven = types(7);
    const five = types(5);

    const first = shownJobTypes(seven, null, false);
    const all = shownJobTypes(seven, null, true);
    const withSixth = shownJobTypes(seven, "type6", false);

    expect(names(first)).toEqual(["type1", "type2", "type3", "type4"]);
    expect(names(all)).toEqual(names(seven));
    expect(names(shownJobTypes(five, null, false))).toEqual(names(five));
    expect(names(withSixth)).toEqual(["type1", "type2", "type3", "type4", "type6"]);
  });

  it("Given a picked type, then its required fields show under Job type and its optional ones in the open part", () => {
    const required = requiredFields(lockout).map(({ key }) => key);
    const optional = optionalFields(lockout).map(({ key }) => key);

    expect(required).toEqual(["unit"]);
    expect(optional).toEqual(["floors"]);
    expect([requiredFields(undefined), optionalFields(undefined)]).toEqual([[], []]);
  });

  it('Given a known phone number, then the customer\'s name and last address fill in, with "Same as last time" under Address', () => {
    const filled = fillFromCustomer({ name: "", address: " " }, sarah);

    expect(filled).toEqual({ name: "Sarah Miller", address: "12 Oak St, Austin, TX 78701" });
    expect(isLastAddress(filled.address, sarah)).toBe(true);
    expect(isLastAddress("1 Main St", sarah)).toBe(false);
    expect(isLastAddress("", { ...sarah, lastAddress: "" })).toBe(false);
    expect(isLastAddress(filled.address, null)).toBe(false);
  });

  it("Given a name or address was typed first, when the number is known, then what was typed stays", () => {
    const named = fillFromCustomer({ name: "Sara", address: "" }, sarah);
    const placed = fillFromCustomer({ name: "", address: "1 Main St" }, sarah);
    const unknown = fillFromCustomer(
      { name: "", address: "" },
      { ...sarah, name: null, lastAddress: null },
    );

    expect(named).toEqual({ name: "Sara", address: "12 Oak St, Austin, TX 78701" });
    expect(placed).toEqual({ name: "Sarah Miller", address: "1 Main St" });
    expect(unknown).toEqual({ name: "", address: "" });
  });

  it("Given Now, Later today and Pick a day, then today is the business's day, not the phone's", () => {
    // 11:30 PM on Dec 15 in Chicago, already Dec 16 in New York.
    const lateEvening = new Date("2026-12-16T05:30:00.000Z");

    expect(whenChoices).toEqual(["now", "today", "scheduled"]);
    expect(todayIn(lateEvening, "America/Chicago")).toBe("2026-12-15");
    expect(todayIn(lateEvening, "America/New_York")).toBe("2026-12-16");
  });

  it("Given Now and the board, then the free techs are those taking offers and on no job, without the caller", () => {
    const board = [
      tech("me"),
      tech("mike"),
      tech("soon", { freeUntil: "2026-12-23T23:15:00.000Z" }),
      tech("busy", { now: onAJob }),
      tech("off", { available: false }),
    ];

    const { others, freeNow } = techsOf(board, "me");

    expect(others.map(({ id }) => id)).toEqual(["mike", "soon", "busy", "off"]);
    expect(freeNow.map(({ id }) => id)).toEqual(["mike", "soon"]);
  });

  it("Given free techs, a later time, no board or nobody free, then the offer asks exactly those, the free ones then, everyone, or nobody", () => {
    const now = offerTo({ freeTechIds: ["mike", "dani"], isLater: false });
    const later = offerTo({ isLater: true });
    const noBoard = offerTo({ isLater: false });
    const nobody = offerTo({ freeTechIds: [], isLater: false });

    expect(now).toEqual({ techIds: ["mike", "dani"], only: "taking_offers" });
    expect(later).toEqual({ only: "free" });
    expect(noBoard).toEqual({});
    expect(nobody).toBeNull();
  });

  // B499. Spec: agent-os/specs/2026-12-23-2115-who-is-free-later
  it("Given ids and a later time, then `offerTo` gives those ids with `only: free`; ids and Now stay `taking_offers`", () => {
    const later = offerTo({ freeTechIds: ["mike", "dani"], isLater: true });
    const now = offerTo({ freeTechIds: ["mike", "dani"], isLater: false });
    const nobodyThen = offerTo({ freeTechIds: [], isLater: true });

    expect(later).toEqual({ techIds: ["mike", "dani"], only: "free" });
    expect(now).toEqual({ techIds: ["mike", "dani"], only: "taking_offers" });
    expect(nobodyThen).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (B622)
describe("the fields of a job type in a form", () => {
  const { fields } = jobType("rekey");

  it("Given a saved job's fields, then a form holds them as typed text, and they go back as they were", () => {
    const saved = [
      { key: "unit", label: "Unit", value: "4B" },
      { key: "floors", label: "Floors", value: 3 },
    ];

    const typed = typedFieldsOf(saved);

    expect(typed).toEqual({ unit: "4B", floors: "3" });
    expect(typedFieldValues(typed, fields)).toEqual({ unit: "4B", floors: 3 });
  });

  it("Given an empty required field and a number that is text, then both are named by their request path; blanks and other types' fields are not sent", () => {
    expect(typedFieldProblems({ unit: " ", floors: "two" }, fields)).toEqual({
      "customFields.unit": "required",
      "customFields.floors": "numberInvalid",
    });
    expect(typedFieldValues({ unit: "4B", floors: "", make: "Ford" }, fields)).toEqual({
      unit: "4B",
    });
  });
});
