// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (F1, Address, When, Who gets it).
// The drawer's rules as plain data; the drawer test checks them on screen.
import type { CustomerLookup, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  emptyDraft,
  fieldErrorsFrom,
  fillFromCustomer,
  fillFromPick,
  formProblems,
  foundLine,
  isLastAddress,
  lookupPhone,
  type NewJobDraft,
  pricePlaceholder,
  problemText,
  toCreateBody,
  whoOf,
  whoOptions,
  withAddress,
} from "./form";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000f1";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const NOW = new Date("2026-12-18T15:00:00Z");

const acType: JobType = {
  id: AC,
  key: "ac_service",
  name: "AC service call",
  icon: "fan",
  durationMinutes: 60,
  priceMinCents: 9500,
  priceMaxCents: 18500,
  fields: [
    { key: "unit", label: "Make, model, year", type: "text", required: true },
    { key: "floors", label: "Floors", type: "number", required: false },
  ],
};

const maria: CustomerLookup = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  businessId: A,
  phone: "+17185550142",
  name: "Maria Lopez",
  pastJobCount: 3,
  lastAddress: "412 7th Ave, Brooklyn 11215 · Apt 4B",
  email: null,
  lastJobAmountCents: 18000,
};

const filled = (parts: Partial<NewJobDraft> = {}): NewJobDraft => ({
  ...emptyDraft(JOB),
  phone: "(718) 555-0142",
  address: "412 7th Ave",
  jobTypeId: AC,
  customFields: { unit: "Honda Civic 2019" },
  ...parts,
});

describe("New job form (F1)", () => {
  it("Given phone, address or job type is empty, when Create job is pressed, then each empty field shows Required", () => {
    const problems = formProblems(emptyDraft(JOB), undefined, NOW);

    expect(problems).toMatchObject({
      phone: "required",
      address: "required",
      jobTypeId: "required",
    });
    expect(problemText("required")).toBe("Required");
  });

  it("Given the API refuses a field (400 validation_failed), when the answer comes back, then its message shows under that field", () => {
    const errors = fieldErrorsFrom([
      { path: "address", message: "Too long" },
      { path: "address", message: "Second" },
      { path: "customFields.unit", message: "Needed" },
    ]);

    expect(errors).toEqual({ address: "Too long", "customFields.unit": "Needed" });
  });

  it("Given the phone of a known customer, when it is typed in full, then name and last address fill in (only empty fields) and Found shows", () => {
    const fromEmpty = fillFromCustomer({ ...emptyDraft(JOB), phone: "7185550142" }, maria);
    const typed = fillFromCustomer(
      { ...emptyDraft(JOB), customerName: "Mary", address: "1 Main St" },
      maria,
    );

    expect(fromEmpty).toMatchObject({ customerName: "Maria Lopez", address: maria.lastAddress });
    expect(isLastAddress(fromEmpty, maria)).toBe(true);
    expect(typed).toMatchObject({ customerName: "Mary", address: "1 Main St" });
    expect(isLastAddress(typed, maria)).toBe(false);
    expect(foundLine(maria)).toBe("Found: Maria Lopez · 3 jobs");
    expect(foundLine({ ...maria, pastJobCount: 1 })).toBe("Found: Maria Lopez · 1 job");
  });

  it("Given (718) 555-0142 or 7185550142, when it is looked up or sent, then both go as +17185550142", () => {
    const body = toCreateBody(filled({ phone: "7185550142" }), {
      businessId: A,
      jobType: acType,
    });

    expect(lookupPhone("(718) 555-0142")).toBe("+17185550142");
    expect(lookupPhone("7185550142")).toBe("+17185550142");
    expect(lookupPhone("718555")).toBeNull();
    expect(body.phone).toBe("+17185550142");
  });

  it("Given a type with a required custom field, when it is left empty, then sending is blocked with Required", () => {
    const problems = formProblems(filled({ customFields: {} }), acType, NOW);
    const numberProblem = formProblems(
      filled({ customFields: { unit: "x", floors: "two" } }),
      acType,
      NOW,
    );

    expect(problems["customFields.unit"]).toBe("required");
    expect(numberProblem["customFields.floors"]).toBe("numberInvalid");
  });

  it("Given a type with a price range, when it is picked, then Price shows $95 to $185 as its placeholder; $150 is sent as 15000 cents and abc is refused", () => {
    const body = toCreateBody(filled({ price: "$150" }), { businessId: A, jobType: acType });
    const problems = formProblems(filled({ price: "abc" }), acType, NOW);

    expect(pricePlaceholder(acType)).toBe("$95 to $185");
    expect(pricePlaceholder({ ...acType, priceMinCents: null })).toBe("");
    expect(body.quotedPriceCents).toBe(15000);
    expect(problems.quotedPriceCents).toBe("priceInvalid");
    expect(problemText("priceInvalid")).toBe("Enter an amount like 150 or 150.50.");
  });

  it("Given an email is typed, when the job is sent, then it goes as customerEmail; left empty, none is sent", () => {
    const typed = toCreateBody(filled({ email: " maria@example.com " }), {
      businessId: A,
      jobType: acType,
    });
    const empty = toCreateBody(filled(), { businessId: A, jobType: acType });

    expect(typed.customerEmail).toBe("maria@example.com");
    expect(empty).not.toHaveProperty("customerEmail");
  });

  it("Given a picked address, when Create job is pressed, then its placeId is sent; typed over, none is", () => {
    const picked = fillFromPick(emptyDraft(JOB), {
      text: "412 7th Ave, Brooklyn, NY",
      placeId: "place_1",
    });
    const pickedBody = toCreateBody(
      { ...picked, phone: "7185550142", jobTypeId: AC, customFields: { unit: "x" } },
      { businessId: A, jobType: acType },
    );
    const typedOver = withAddress(picked, "412 7th Ave, Brooklyn, NY 11215");

    expect(pickedBody.placeId).toBe("place_1");
    expect(pickedBody.address).toBe("412 7th Ave, Brooklyn, NY");
    expect(typedOver.picked).toBeNull();
  });

  it("Given Now (the default), when the job is sent, then no scheduledAt is sent", () => {
    const body = toCreateBody(filled({ scheduledAt: "2026-12-19T20:00:00.000Z" }), {
      businessId: A,
      jobType: acType,
    });

    expect(body).not.toHaveProperty("scheduledAt");
  });

  it("Given a picked time in the past, when Create job is pressed, then Pick a time later than now shows", () => {
    const problems = formProblems(
      filled({ when: "scheduled", scheduledAt: "2026-12-18T14:00:00.000Z" }),
      acType,
      NOW,
    );
    const later = formProblems(
      filled({ when: "scheduled", scheduledAt: "2026-12-19T20:00:00.000Z" }),
      acType,
      NOW,
    );

    expect(problems.scheduledAt).toBe("scheduledPast");
    expect(problemText("scheduledPast")).toBe("Pick a time later than now");
    expect(later).toEqual({});
  });

  it("Given the open job warning was seen, when Create anyway is sent, then allowOpenJob is true with the same id", () => {
    const body = toCreateBody(filled(), { businessId: A, jobType: acType, allowOpenJob: true });

    expect(body).toMatchObject({
      id: JOB,
      allowOpenJob: true,
      customFields: { unit: "Honda Civic 2019" },
    });
  });
});

describe("Who gets it (B79)", () => {
  it("Given job.assign, when the drawer opens, then Send to free techs (chosen) and Leave unassigned show", () => {
    const fresh = whoOptions({ canAssign: true, who: emptyDraft(JOB).who });
    const none = whoOptions({ canAssign: true, who: "none" });

    expect(fresh).toEqual([
      { id: "free", selected: true },
      { id: "none", selected: false },
    ]);
    expect(none.find((one) => one.selected)?.id).toBe("none");
  });

  it("Given no job.assign, when the drawer opens, then Who gets it is hidden and only Create job is sent", () => {
    expect(whoOptions({ canAssign: false, who: "free" })).toEqual([]);
    expect(whoOf(filled({ who: "free" }), { canAssign: false })).toBe("none");
    expect(whoOf(filled({ who: "free" }), { canAssign: true })).toBe("free");
  });
});
