// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (F1, Address, When, Who gets it).
// The drawer's rules as plain data; the drawer test checks them on screen.
import { type CustomerLookup, createJob, type JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { priceRangeText } from "../ui";
import {
  asDraft,
  draftLength,
  emptyDraft,
  fieldErrorsFrom,
  fillFromCustomer,
  fillFromPick,
  formProblems,
  foundLine,
  isLastAddress,
  lengthChips,
  lookupPhone,
  type NewJobDraft,
  problemText,
  toCreateBody,
  usualPrice,
  withAddress,
  withJobType,
  withSlot,
} from "./form";
import { settledPick, whoCard } from "./who";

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
  lastAddress: "412 7th Ave, Brooklyn 11215, Apt 4B",
  email: null,
  company: null,
  properties: [],
  lastJobAmountCents: 18000,
};

const filled = (parts: Partial<NewJobDraft> = {}): NewJobDraft => ({
  ...emptyDraft(JOB),
  phone: "718-555-0142",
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

  it("Given the phone of a known customer, when it is typed in full, then name and last address fill in (only empty fields) and the past jobs show", () => {
    const fromEmpty = fillFromCustomer({ ...emptyDraft(JOB), phone: "7185550142" }, maria);
    const typed = fillFromCustomer(
      { ...emptyDraft(JOB), customerName: "Mary", address: "1 Main St" },
      maria,
    );

    expect(fromEmpty).toMatchObject({ customerName: "Maria Lopez", address: maria.lastAddress });
    expect(isLastAddress(fromEmpty, maria)).toBe(true);
    expect(typed).toMatchObject({ customerName: "Mary", address: "1 Main St" });
    expect(isLastAddress(typed, maria)).toBe(false);
    expect(foundLine(maria)).toBe("3 past jobs, last $180");
    expect(foundLine({ ...maria, pastJobCount: 1 })).toBe("1 past job, last $180");
    expect(foundLine({ ...maria, lastJobAmountCents: 18050 })).toBe("3 past jobs, last $180.50");
  });

  it("Given 718-555-0142 or 7185550142, when it is looked up or sent, then both go as +17185550142", () => {
    const body = toCreateBody(filled({ phone: "7185550142" }), {
      businessId: A,
      jobType: acType,
    });

    expect(lookupPhone("718-555-0142")).toBe("+17185550142");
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

  it("Given a type with a price range, when it is picked, then Price shows $95 to $185; $150 is sent as 15000 cents and abc is refused", () => {
    const body = toCreateBody(filled({ price: "$150" }), { businessId: A, jobType: acType });
    const problems = formProblems(filled({ price: "abc" }), acType, NOW);

    expect(usualPrice(acType)).toBe("$95 to $185");
    expect(usualPrice({ ...acType, priceMinCents: null })).toBe("");
    expect(body.quotedPriceCents).toBe(15000);
    expect(problems.quotedPriceCents).toBe("priceInvalid");
    expect(problemText("priceInvalid")).toBe("Enter an amount like 150 or 150.50.");
  });

  // Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310)
  it("Given the new job form, when a job type with a range is picked, then the line under Price shows `$95 to $185` (same words from `features/ui`)", () => {
    const shared = priceRangeText(9500, 18500);

    const placeholder = usualPrice(acType);

    expect(placeholder).toBe("$95 to $185");
    expect(placeholder).toBe(shared);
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

  it("Given a picked address, when Create job is pressed, then its placeId is sent, also with an apt added after it (B991); typed over, none is", () => {
    const picked = fillFromPick(emptyDraft(JOB), {
      text: "412 7th Ave, Brooklyn, NY",
      placeId: "place_1",
    });
    const pickedBody = toCreateBody(
      { ...picked, phone: "7185550142", jobTypeId: AC, customFields: { unit: "x" } },
      { businessId: A, jobType: acType },
    );
    const added = withAddress(picked, "412 7th Ave, Brooklyn, NY, Apt 4");
    const typedOver = withAddress(added, "414 7th Ave, Brooklyn, NY");

    expect(pickedBody.placeId).toBe("place_1");
    expect(pickedBody.address).toBe("412 7th Ave, Brooklyn, NY");
    expect(toCreateBody(added, { businessId: A, jobType: acType })).toMatchObject({
      address: "412 7th Ave, Brooklyn, NY, Apt 4",
      placeId: "place_1",
    });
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

describe("Who gets it", () => {
  const view = {
    pick: emptyDraft(JOB),
    can: { canAssign: true, canAccept: true, canList: true },
    isNow: true,
    techs: null,
    freeAt: null,
    isAsking: false,
    isLoading: false,
    timeZone: "UTC",
  };

  it("Given `job.assign` and a new draft, then Everyone free is picked, over I'll do it and Decide later", () => {
    const card = whoCard(view);

    expect(card?.everyone).toMatchObject({ title: "Everyone free", picked: true });
    expect(card?.others).toEqual([
      { value: "me", label: "I'll do it", picked: false },
      { value: "none", label: "Decide later", picked: false },
    ]);
  });

  it("Given no `job.assign`, then there is no card and only the job is made", () => {
    const office = { ...view, can: { ...view.can, canAssign: false } };

    expect(whoCard(office)).toBeNull();
    expect(settledPick(office).who).toBe("none");
  });

  it("Given a kept draft with one tech and nobody named, then it reads Everyone free", () => {
    expect(settledPick({ ...view, pick: { who: "one", techId: null, techIds: [] } }).who).toBe(
      "free",
    );
  });

  it("Given a draft from before `techIds`, then it opens; given techs that are no texts, then it does not", () => {
    const { techIds: _techIds, ...old } = emptyDraft(JOB);

    expect(asDraft(old)?.techIds).toEqual([]);
    expect(asDraft({ ...old, techIds: [1] })).toBeNull();
  });
});

describe("New job from a calendar slot (B536)", () => {
  const ME = "0193b6a0-7c00-7000-8000-0000000000a9";
  const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
  const scheduledAt = "2026-12-20T00:00:00.000Z";
  const at = { when: "scheduled", scheduledAt };

  it.each([
    ["a tech's slot", MIKE, true, "none", { who: "one", techId: MIKE }],
    ["the caller's own", ME, true, "free", { who: "me", techId: null }],
    ["the caller's own without `job.accept`", ME, false, "one", { who: "free", techId: null }],
    ["no tech, a tech kept", null, true, "one", { who: "free", techId: null }],
    ["no tech, Me kept", null, true, "me", { who: "free", techId: null }],
    ["no tech, Decide later kept", null, true, "none", { who: "none", techId: null }],
  ] as const)(
    "Given %s, when the slot is put in, then only When and Who gets it change",
    (_, techId, canAccept, who, picked) => {
      const draft = filled({ who, techId: who === "one" ? MIKE : null });

      const next = withSlot(
        draft,
        { businessId: A, scheduledAt, techId },
        { userId: ME, canAccept },
      );

      expect(next).toEqual({ ...draft, ...at, ...picked });
    },
  );
});

// Spec: agent-os/specs/2026-12-19-0605-web-job-length (B272). Design jobs-new-job-drawer
// (212:10536): Length 1 h | 1 h 30 min | 2 h | Other in the Job card.
describe("Length chips (B272)", () => {
  const HEATER = "0193b6a0-7c00-7000-8000-0000000000e4";
  const RISER = "0193b6a0-7c00-7000-8000-0000000000e5";
  const waterHeater: JobType = {
    id: HEATER,
    key: "water_heater_repair",
    name: "Water heater repair",
    icon: "water",
    durationMinutes: 90,
    priceMinCents: null,
    priceMaxCents: null,
    fields: [],
  };
  const riser: JobType = {
    ...waterHeater,
    id: RISER,
    key: "riser",
    name: "Riser",
    durationMinutes: 45,
  };
  const heaterJob = (parts: Partial<NewJobDraft> = {}): NewJobDraft =>
    filled({ jobTypeId: HEATER, customFields: {}, ...parts });
  const bodyFor = (draft: NewJobDraft, jobType: JobType) =>
    toCreateBody(draft, { businessId: A, jobType }) as Record<string, unknown>;
  const picked = (draft: NewJobDraft, jobType: JobType) =>
    lengthChips(draft, jobType).filter((chip) => chip.selected);

  it("Given the owner picks Water heater repair (90 min), when the Job card shows, then Length shows 1 h, 1 h 30 min, 2 h, Other with 1 h 30 min picked", () => {
    const draft = withJobType(heaterJob({ jobTypeId: null }), HEATER);

    const chips = lengthChips(draft, waterHeater);

    expect(chips.map((chip) => chip.label)).toEqual(["1 h", "1 h 30 min", "2 h", "Other"]);
    expect(picked(draft, waterHeater).map((chip) => chip.label)).toEqual(["1 h 30 min"]);
  });

  it('Given a job type of 45 minutes, when it is picked, then Other is picked and reads "Other, 45 min"', () => {
    const draft = withJobType(heaterJob({ jobTypeId: null }), RISER);

    const chips = picked(draft, riser);

    expect(chips).toHaveLength(1);
    expect(chips[0]?.minutes).toBeNull();
    expect(chips[0]?.label).toBe("Other, 45 min");
  });

  it("Given the owner clicked 2 h, when they pick another job type, then the length goes back to that job type's length", () => {
    const clicked = heaterJob({ durationMinutes: 120 });

    const next = withJobType(clicked, RISER);

    expect(next.jobTypeId).toBe(RISER);
    expect(next.durationMinutes).toBeNull();
    expect(draftLength(next, riser)).toBe(45);
  });

  it("Given the owner clicked 2 h, when they pick the same job type again, then 2 h stays picked", () => {
    const clicked = heaterJob({ durationMinutes: 120 });

    const same = withJobType(clicked, HEATER);

    expect(same.durationMinutes).toBe(120);
    expect(picked(same, waterHeater).map((chip) => chip.label)).toEqual(["2 h"]);
  });

  it("Given the owner types 150 in Other, when Create job is pressed, then createJob is sent with `durationMinutes` 150", () => {
    const draft = heaterJob({ durationMinutes: 150 });

    const problems = formProblems(draft, waterHeater, NOW);
    const body = bodyFor(draft, waterHeater);

    expect(problems).toEqual({});
    expect(body.durationMinutes).toBe(150);
  });

  it('Given the owner types 0, 2000 or "abc" in Other, when Create job is pressed, then nothing is sent and "Enter 5 to 1440 minutes." shows under Length', () => {
    const tooShort = heaterJob({ durationMinutes: 0 });
    const tooLong = heaterJob({ durationMinutes: 2000 });
    const notWhole = heaterJob({ durationMinutes: 7.5 });

    const problems = [tooShort, tooLong, notWhole].map((one) =>
      formProblems(one, waterHeater, NOW),
    );

    expect(problems).toEqual([
      { durationMinutes: "lengthInvalid" },
      { durationMinutes: "lengthInvalid" },
      { durationMinutes: "lengthInvalid" },
    ]);
    expect(problemText("lengthInvalid" as Parameters<typeof problemText>[0])).toBe(
      "Enter 5 to 1440 minutes.",
    );
  });

  it("Given the owner did not touch Length, when Create job is pressed, then createJob is sent with the job type's length as `durationMinutes`", () => {
    const draft = heaterJob();

    const body = bodyFor(draft, waterHeater);

    expect(emptyDraft(JOB).durationMinutes).toBeNull();
    expect(body.durationMinutes).toBe(90);
  });

  it("Given the owner clicked 2 h, when Create job is pressed, then createJob is sent with `durationMinutes` 120", () => {
    const draft = heaterJob({ durationMinutes: 120 });

    const body = bodyFor(draft, waterHeater);

    expect(body.durationMinutes).toBe(120);
  });

  it("Given a draft saved in the tab before this change (no length), when the drawer opens, then the draft loads with the job type's length", () => {
    const { durationMinutes: _length, ...older } = heaterJob({ durationMinutes: null });

    const loaded = asDraft(JSON.parse(JSON.stringify(older)));

    expect(loaded).not.toBeNull();
    expect(loaded?.durationMinutes).toBeNull();
    expect(loaded && bodyFor(loaded, waterHeater).durationMinutes).toBe(90);
  });
});

// Spec: agent-os/specs/2026-12-22-1300-web-new-job-fields (B366).
describe("New job sends the phone's fields (B366)", () => {
  const bodyFor = (parts: Partial<NewJobDraft>) =>
    toCreateBody(filled(parts), { businessId: A, jobType: acType });

  it('Given all four are filled, when Create job is pressed, then `createJob` gets `urgent` true, the `notes`, the `leadSource`, and `address` as "412 7th Ave, Apt 4B"', () => {
    const body = bodyFor({
      aptNote: " Apt 4B ",
      urgent: true,
      leadSource: "yelp",
      notes: " Dog in the yard ",
    });

    expect(body).toMatchObject({
      urgent: true,
      notes: "Dog in the yard",
      leadSource: "yelp",
      address: "412 7th Ave, Apt 4B",
    });
  });

  it("Given all four are left alone, or the apt note and notes hold only spaces, when Create job is pressed, then the job is sent with `urgent` false, the address alone, and no `notes` or `leadSource`", () => {
    const alone = bodyFor({});
    const spaces = bodyFor({ aptNote: "   ", notes: "   " });

    for (const body of [alone, spaces]) {
      expect(body).toMatchObject({ urgent: false, address: "412 7th Ave" });
      expect(body).not.toHaveProperty("notes");
      expect(body).not.toHaveProperty("leadSource");
    }
  });

  it("Given a picked address suggestion and an apt note, when Create job is pressed, then `placeId` is still sent", () => {
    const body = bodyFor({
      address: "412 7th Ave, Brooklyn, NY",
      picked: { placeId: "place_1", address: "412 7th Ave, Brooklyn, NY" },
      aptNote: "Apt 4B",
    });

    expect(body.address).toBe("412 7th Ave, Brooklyn, NY, Apt 4B");
    expect(body.placeId).toBe("place_1");
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
describe("Job text in the Create job body (B524)", () => {
  it("Given a name, address, apt note and custom text with a tab or line break inside, when the form builds the body, then each is one space and the contract accepts it", () => {
    const draft = filled({
      customerName: "Maria\tLopez",
      address: "412 7th Ave\r\nBrooklyn",
      aptNote: "Apt\n\t4B",
      customFields: { unit: "Honda\tCivic" },
    });

    const body = toCreateBody(draft, { businessId: A, jobType: acType });

    expect(body).toMatchObject({
      customerName: "Maria Lopez",
      address: "412 7th Ave Brooklyn, Apt 4B",
      customFields: { unit: "Honda Civic" },
    });
    expect(createJob.body.safeParse(body).error?.issues ?? []).toEqual([]);
  });

  it("Given a picked address with a tab or line break inside, when the form builds the body, then its place is still sent", () => {
    const draft = fillFromPick(filled(), { text: "412 7th Ave\n Brooklyn\t", placeId: "place_1" });
    const retyped = { ...draft, address: "412 7th Ave  Brooklyn" };
    const other = { ...draft, address: "9 Oak St" };

    const [body, same, moved] = [draft, retyped, other].map((one) =>
      toCreateBody(one, { businessId: A, jobType: acType }),
    );

    expect(body).toMatchObject({ address: "412 7th Ave  Brooklyn", placeId: "place_1" });
    expect(same?.placeId).toBe("place_1");
    expect(moved).not.toHaveProperty("placeId");
  });

  it("Given a name, apt note and custom text of control characters only, when the form builds the body, then they are left out", () => {
    const draft = filled({
      customerName: "\u0000",
      address: "9 Oak St",
      aptNote: "\u0007",
      customFields: { unit: "\u0000" },
    });

    const body = toCreateBody(draft, { businessId: A, jobType: acType });

    expect(body).not.toHaveProperty("customerName");
    expect(body).toMatchObject({ address: "9 Oak St", customFields: {} });
  });

  it("Given notes of two lines, when the form builds the body, then both lines stay", () => {
    const draft = filled({ notes: "Gate 42\nDog in the yard" });

    const body = toCreateBody(draft, { businessId: A, jobType: acType });

    expect(createJob.body.parse(body).notes).toBe("Gate 42\nDog in the yard");
  });

  it("Given notes with an invisible control character and half an emoji, when the form builds the body, then they are gone, tabs and lines stay, and the contract accepts it", () => {
    const draft = filled({ notes: "Gate\u000042\tleft\r\nDog in the yard \ud83d" });

    const body = toCreateBody(draft, { businessId: A, jobType: acType });

    expect(body.notes).toBe("Gate 42\tleft\nDog in the yard");
    expect(createJob.body.safeParse(body).success).toBe(true);
  });

  it("Given notes of control characters only, when the form builds the body, then they are left out", () => {
    const draft = filled({ notes: "\u0000\u0007" });

    const body = toCreateBody(draft, { businessId: A, jobType: acType });

    expect(body).not.toHaveProperty("notes");
  });
});
