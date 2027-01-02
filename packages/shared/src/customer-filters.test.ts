// Spec: agent-os/specs/2027-01-02-0010-customer-filters (B1002): what both apps hold and say.
import { describe, expect, it } from "vitest";
import type { CustomerFilters } from "./contract/customer-filters";
import {
  customerChips,
  customerFilterTexts,
  customerPillOf,
  type FilterWords,
  filterPartText,
  isCustomerFiltered,
  isSameMix,
  lastJobText,
  rangeText,
  rangeTexts,
  readRange,
  showsOwed,
  withCustomerPill,
  withFilterPick,
} from "./customer-filters";
import { createTranslator } from "./i18n/translator";

const t = createTranslator({ locale: "en-US", texts: customerFilterTexts });
const words: FilterWords = {
  t,
  today: "2027-01-02",
  me: "olive",
  choices: {
    jobTypes: [
      { id: "rekey", name: "Rekey" },
      { id: "safe", name: "Safe opening" },
    ],
    cities: ["Springfield", "Summit"],
    techs: [
      { id: "dana", name: "Dana Stone" },
      { id: "olive", name: "Olive" },
    ],
  },
};

describe("picks", () => {
  it("Given a pick is pressed twice, then it is off and its part is gone", () => {
    const once = withFilterPick({}, "cities", "Summit");
    expect(once).toEqual({ cities: ["Summit"] });
    expect(withFilterPick(once, "cities", "Summit")).toEqual({});
    expect([isCustomerFiltered(once), isCustomerFiltered({})]).toEqual([true, false]);
  });

  it("Given a pill, then the others picks stay; both at once are no pill", () => {
    const filters = withCustomerPill({ cities: ["Summit"] }, "not_paid");
    expect(filters).toEqual({ cities: ["Summit"], standing: ["not_paid"] });
    expect(customerPillOf(filters)).toBe("not_paid");
    expect(customerPillOf(withFilterPick(filters, "standing", "coming_up"))).toBeNull();
    expect(customerPillOf(withCustomerPill(filters, "all"))).toBe("all");
  });
});

describe("two typed numbers", () => {
  it.each([
    ["jobCount", "2", "", { ok: true, range: { from: 2 } }],
    ["paidCents", "$300", "3,000", { ok: true, range: { from: 30000, to: 300000 } }],
    ["paidCents", " ", "", { ok: true, range: undefined }],
    ["paidCents", "", "0", { ok: true, range: { to: 0 } }],
    ["jobCount", "2.5", "", { ok: false, problem: "wrongNumber" }],
    ["paidCents", "-5", "", { ok: false, problem: "wrongNumber" }],
    ["paidCents", "99999999999", "", { ok: false, problem: "wrongNumber" }],
    ["jobCount", "5", "2", { ok: false, problem: "wrongOrder" }],
  ] as const)("Given %s from %j to %j, then %j", (part, from, to, read) => {
    expect(readRange(part, { from, to })).toEqual(read);
  });

  it("Given a range, then its fields and its words", () => {
    expect(rangeTexts("paidCents", { from: 30000, to: 300000 })).toEqual({
      from: "$300",
      to: "$3,000",
    });
    expect(rangeText("paidCents", { from: 30000, to: 300000 }, t)).toBe("$300 to $3,000");
    expect(rangeText("jobCount", { from: 2 }, t)).toBe("2 or more");
    expect(rangeText("jobCount", { to: 1 }, t)).toBe("Up to 1");
    expect(rangeText("paidCents", { to: 0 }, t)).toBe("Nothing yet");
  });
});

describe("words", () => {
  it.each([
    ["last_month", "Last month"],
    [{ from: "2026-05-01" }, "Since May 1, 2026"],
    [{ from: "2027-01-01", to: "2027-01-02" }, "Jan 1 to Jan 2"],
    [{ from: "2027-01-01", to: "2027-01-01" }, "Jan 1"],
    [{ to: "2027-01-01" }, "Until Jan 1"],
  ] as const)("Given the last job %j, then %s", (lastJob, text) => {
    expect(lastJobText(lastJob, words.today, t)).toBe(text);
  });

  const MIX: CustomerFilters = {
    lastJob: "last_month",
    jobCount: { from: 2 },
    standing: ["not_paid"],
    jobTypeIds: ["rekey", "safe"],
    cities: ["Springfield", "Summit"],
    techIds: ["olive"],
  };

  it("Given picks, then a chip for each that no pill says, and its x takes only it off", () => {
    const chips = customerChips(MIX, words);

    expect(chips.map(({ label }) => label)).toEqual([
      "Last month",
      "2 or more jobs",
      "Rekey",
      "Safe opening",
      "2 cities",
      "You",
    ]);
    expect(chips[2]?.without).toEqual({ ...MIX, jobTypeIds: ["safe"] });
    expect(chips[4]?.without.cities).toBeUndefined();
  });

  it("Given a part, then its line says what is picked, or any", () => {
    const line = (part: Parameters<typeof filterPartText>[0], filters = MIX) =>
      filterPartText(part, filters, words).text;
    expect([line("jobTypeIds"), line("cities"), line("techIds"), line("paidCents")]).toEqual([
      "Rekey, 1 more",
      "2 cities",
      "You",
      "Any",
    ]);
    expect([line("lastJob", {}), line("techIds", {})]).toEqual(["Any time", "Anyone"]);
  });
});

describe("a mix", () => {
  it("Given the same picks in another order, then it is the same mix; another sort is not", () => {
    const one = { filters: { cities: ["A", "B"], jobCount: { from: 1 } }, order: "paid" } as const;
    const two = { filters: { jobCount: { from: 1 }, cities: ["B", "A"] }, order: "paid" } as const;
    const mix = (value: unknown) => value as Parameters<typeof isSameMix>[0];
    expect(isSameMix(mix(one), mix(two))).toBe(true);
    expect(isSameMix(mix(one), mix({ ...two, order: "name" }))).toBe(false);
  });

  it("Given Not paid, or a sort or a filter by what they owe, then what they owe shows", () => {
    expect(showsOwed({ filters: { standing: ["not_paid"] }, order: "last_job" })).toBe(true);
    expect(showsOwed({ filters: {}, order: "owes" })).toBe(true);
    expect(showsOwed({ filters: {}, order: "paid" })).toBe(false);
  });
});
