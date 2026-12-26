// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379): The short form, Customer and address.
// Assumed:
//   form.ts: isMoreOpen(pressed, draft, jobType); `pressed` is null until the link or Hide is pressed
//     moreAfterEdit(pressed, draft, jobType): the next `pressed`, asked with the draft before the edit
//     moreAfterProblems(pressed, errors, jobType): the next `pressed` after a refused send
//     moreLabel(draft, jobType), usualPrice(jobType): "" when the type has no range
//   customer-chip.ts: showsName({ name, customer, isKeptOpen }); typing in Name or Change name keeps it open
// Screens don't load in node, so the order of rows is read from disk. In CustomerRows.tsx and MorePart.tsx the
// fields stand in the file in the order they show; every word is a t("key") there.
import type { JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { en, type TextKey } from "../../i18n/en";
import { businessRow } from "./business";
import { customerChipText, showsName } from "./customer-chip";
import { A, B, filled, JOB, lockout, sarah } from "./fake-new-job";
import {
  emptyDraft,
  fillFromCustomer,
  fillFromPick,
  isMoreOpen,
  lookupPhone,
  moreAfterEdit,
  moreAfterProblems,
  moreLabel,
  type NewJobDraft,
  toCreateBody,
  usualPrice,
  withStreet,
} from "./form";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
/** The component's code without comments; a file that is not there yet is empty. */
const read = (name: string) => {
  const url = new URL(`./components/${name}.tsx`, import.meta.url);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
/** Where the word stands in the code, by any New job key that has it; -1: nowhere. */
const placeOf = (code: string, word: string): number => {
  const keys = (Object.keys(en) as TextKey[]).filter(
    (key) => key.startsWith("newJob.") && en[key] === word,
  );
  const places = keys.map((key) => code.indexOf(`t("${key}"`)).filter((at) => at >= 0);
  return places.length === 0 ? -1 : Math.min(...places);
};
const expectInOrder = (places: number[]) => {
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
};

const bodyOf = (draft: NewJobDraft) => toCreateBody(draft, { businessId: A, jobType: lockout });

describe("The short form", () => {
  it('Given a new job, when the sheet opens, then Phone, Name, Address, Job type, When and Who gets it show in that order, and the rest is under "Add price, notes or source"', () => {
    const form = read("NewJobForm");
    const customer = read("CustomerRows");
    const rows = ["CustomerRows", "JobTypeRow", "WhenRow", "WhoRow", "MorePart"];

    const isOpen = isMoreOpen(null, emptyDraft(JOB), undefined);

    expectInOrder(rows.map((row) => form.indexOf(`<${row}`)));
    expectInOrder(["Phone", "Name", "Address"].map((word) => placeOf(customer, word)));
    expect(isOpen).toBe(false);
    expect(moreLabel(emptyDraft(JOB), undefined)).toBe("Add price, notes or source");
  });

  it('Given the open part, then it has the optional custom fields, Price, Length, Apt or gate, Email, Notes for the tech, "Where did they find you?" and Urgent in that order', () => {
    const more = read("MorePart");
    const words = ["Apt or gate", "Email", "Notes for the tech", "Where did they find you?"];

    const places = [
      more.indexOf("optionalFields("),
      placeOf(more, "Price"),
      more.indexOf("<LengthChips"),
      ...words.map((word) => placeOf(more, word)),
      placeOf(more, "Urgent"),
    ];

    expectInOrder(places);
  });

  it("Given a draft with a value in a hidden field, then that part opens by itself; given only the job type's own length, then it stays closed", () => {
    const typed: Partial<NewJobDraft>[] = [
      { price: "150" },
      { aptNote: "4B" },
      { customerEmail: "sarah@example.com" },
      { notes: "Dog" },
      { durationMinutes: 90 },
      { leadSource: "yelp" },
      { urgent: true },
      { customFields: { door: "Front", floors: "2" } },
    ];

    const opened = typed.map((parts) => isMoreOpen(null, filled(parts), lockout));

    expect(opened).toEqual(typed.map(() => true));
    expect(isMoreOpen(null, filled(), lockout)).toBe(false);
  });

  it("Given a problem on a hidden field, from the form or the API, then that part opens", () => {
    const afterHide = false;

    const price = moreAfterProblems(afterHide, { quotedPriceCents: "Enter an amount" }, lockout);
    const phone = moreAfterProblems(afterHide, { phone: "Required" }, lockout);

    expect(isMoreOpen(price, filled({ price: "abc" }), lockout)).toBe(true);
    expect(isMoreOpen(phone, filled({ price: "150" }), lockout)).toBe(false);
  });

  it('Given Hide after a price was typed, then the link reads "Show price, notes and source" and the price is still sent', () => {
    const draft = filled({ price: "180" });
    const pressedHide = false;

    const isOpen = isMoreOpen(pressedHide, draft, lockout);

    expect(isOpen).toBe(false);
    expect(moreLabel(draft, lockout)).toBe("Show price, notes and source");
    expect(bodyOf(draft).quotedPriceCents).toBe(18000);
  });

  it("Given the last value of the open part is emptied, then the part stays open", () => {
    const before = filled({ price: "1" });

    const pressed = moreAfterEdit(null, before, lockout);

    expect(isMoreOpen(pressed, filled({ price: "" }), lockout)).toBe(true);
    expect(moreAfterEdit(false, before, lockout)).toBe(false);
    expect(isMoreOpen(moreAfterEdit(null, filled(), lockout), filled(), lockout)).toBe(false);
  });

  it("Given 7 job types, then the first 4 and More show, and More shows them all; given 5, then all show with no More; given the sixth is picked, then it shows too", () => {
    const row = read("JobTypeRow");

    // The rule itself is in packages/shared/src/new-job.test.ts.
    expect(row).toContain("shownJobTypes(");
    expect(row).toMatch(/<ChoiceChips[\s\S]*\bmore=/);
    expect(placeOf(row, "More")).toBeGreaterThan(-1);
  });

  it("Given a picked type, then its required fields show under Job type and its optional ones in the open part", () => {
    const row = read("JobTypeRow");
    const more = read("MorePart");

    expect(row).toContain("requiredFields(");
    expect(row).not.toContain("optionalFields(");
    expect(more).toContain("optionalFields(");
    expect(more).not.toContain("requiredFields(");
  });

  it("Given job types are loading, failed, offline or none, then that line shows in place of the chips", () => {
    const row = read("JobTypeRow");
    const lines = [
      "newJob.typesLoading",
      "newJob.typesFailed",
      "newJob.typesOffline",
      "newJob.typesEmpty",
    ] as const;

    const missing = lines.filter((key) => !row.includes(`"${key}"`));

    expect(missing).toEqual([]);
    expect(row).toContain("refetch(");
  });

  it('Given a type with a price range, then "Usually $120 to $220" is under Price; without one there is no line', () => {
    const noRange: JobType = { ...lockout, priceMinCents: null };

    expect(usualPrice(lockout)).toBe("Usually $120 to $220");
    expect(usualPrice(noRange)).toBe("");
    expect(usualPrice(undefined)).toBe("");
  });

  it("Given 2 businesses, then the Business row is first; given one, then there is none", () => {
    const form = read("NewJobForm");
    const rowFor = (ids: string[]) =>
      businessRow({
        businesses: Object.fromEntries(ids.map((id) => [id, ["job.create"]])),
        chosenId: A,
        fixed: false,
        names: [],
      });

    expect(rowFor([A, B])).not.toBeNull();
    expect(rowFor([A])).toBeNull();
    // The screen hands the row in as `businessRow`: the form knows no list of businesses.
    expectInOrder([form.search(/\{(\w+\.)?businessRow\}/), form.indexOf("<CustomerRows")]);
  });
});

describe("Customer and address", () => {
  const known = { name: "Sarah Miller", customer: sarah, isKeptOpen: false };

  it('Given a known phone number, then the customer\'s name and last address fill in, with "Sarah Miller · 3 past jobs, last $180" under Phone and "Same as last time" under Address', () => {
    const draft = fillFromCustomer({ ...emptyDraft(JOB), phone: "5122014410" }, sarah);
    const rows = read("CustomerRows");

    expect(draft).toMatchObject({ customerName: "Sarah Miller", street: sarah.lastAddress });
    expect(customerChipText(sarah)).toBe("Sarah Miller · 3 past jobs, last $180");
    expect(rows).toContain("isLastAddress(");
    expect(placeOf(rows, "Same as last time")).toBeGreaterThan(-1);
  });

  it('Given a known customer with no done job, then the line has the name and the count; with no job, "New customer"; with no name, no name and no dot', () => {
    const lineOf = (parts: Partial<typeof sarah>) => customerChipText({ ...sarah, ...parts });

    expect(lineOf({ lastJobAmountCents: null })).toBe("Sarah Miller · 3 past jobs");
    expect(lineOf({ pastJobCount: 0, lastJobAmountCents: null })).toBe("New customer");
    expect(lineOf({ name: null })).toBe("3 past jobs, last $180");
  });

  it("Given the known customer's name was filled in, then the Name field is hidden; given Change name, then it shows and the new name is sent", () => {
    const afterFill = showsName(known);
    const afterChangeName = showsName({ ...known, isKeptOpen: true });

    expect(afterFill).toBe(false);
    expect(afterChangeName).toBe(true);
    expect(placeOf(read("CustomerRows"), "Change name")).toBeGreaterThan(-1);
    expect(bodyOf(filled({ customerName: "Sarah Cole" })).customerName).toBe("Sarah Cole");
  });

  it("Given a number nobody has used, a known customer with no name, a failed lookup or half a number, then the Name field shows", () => {
    const halfNumber = lookupPhone("512201");
    // The hook gives no customer for all but the second.
    const nobody = showsName({ name: "", customer: null, isKeptOpen: false });
    const noName = showsName({
      name: "",
      customer: { ...sarah, name: null },
      isKeptOpen: false,
    });

    expect(halfNumber).toBeNull();
    expect([nobody, noName]).toEqual([true, true]);
  });

  it("Given a name or address was typed first, when the number is known, then what was typed stays and the Name field stays", () => {
    const typed = { ...emptyDraft(JOB), customerName: "Sara", street: "1 Main St" };

    const draft = fillFromCustomer(typed, sarah);

    expect(draft).toMatchObject({ customerName: "Sara", street: "1 Main St" });
    expect(showsName({ ...known, name: draft.customerName })).toBe(true);
  });

  it("Given a typed name that becomes equal to the known one, then the field stays while it is open", () => {
    const isKeptOpen = true;

    const shows = showsName({ name: "Sarah Miller", customer: sarah, isKeptOpen });

    expect(shows).toBe(true);
  });

  it("Given a picked suggestion, then its `placeId` is sent; given the text is changed after, then none is", () => {
    const pick = { street: "12 Oak St, Austin", placeId: "place_1" };
    const picked = fillFromPick(filled(), pick);

    const changed = withStreet(picked, "12 Oak St, Austin 2");

    expect(bodyOf(picked).placeId).toBe("place_1");
    expect(bodyOf(changed)).not.toHaveProperty("placeId");
  });
});

// Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640). The rules: shared's phone.test.ts, address.test.ts.
describe("What Edan's iPhone showed", () => {
  it("Given New job and Add a job, then Close is beside the title, and off while the job is sent", () => {
    for (const file of ["NewJobForm", "../screens/AddJobScreen"]) {
      expect(read(file)).toMatch(
        /action=\{\{ label: t\("newJob\.close"\), onPress: \w+, disabled: form\.sending \}\}/,
      );
    }
  });

  it("Given Phone and Address, then an odd number and a town alone each have a hint, and a known customer's line wins", () => {
    const rows = read("CustomerRows");

    expectInOrder(['t("newJob.phone.odd")', "customerChipText("].map((part) => rows.indexOf(part)));
    expectInOrder(
      ['t("newJob.address.noNumber")', 't("newJob.address.lastUsed")'].map((part) =>
        rows.indexOf(part),
      ),
    );
    expect(rows).toContain("isOddPhone(draft.phone)");
    expect(rows).toContain("lacksStreetNumber(draft.street)");
  });
});
