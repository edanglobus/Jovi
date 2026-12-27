// Spec: agent-os/specs/2026-12-14-1150-create-job-screen (F1 lines)
import { type Customer, createJob, type JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { createDraftStore, type DraftStorage } from "./draft-store";
import {
  draftLength,
  emptyDraft,
  fieldErrorsFrom,
  fillFromCustomer,
  fillFromPick,
  formProblems,
  isBlankDraft,
  lengthChips,
  lookupPhone,
  type NewJobDraft,
  toCreateBody,
  withJobType,
} from "./form";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const CAR = "0193b6a0-7c00-7000-8000-0000000000e1";

const carLockout: JobType = {
  id: CAR,
  key: "car_lockout",
  name: "Car lockout",
  icon: "car",
  durationMinutes: 30,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [
    { key: "vehicle_make", label: "Vehicle make", type: "text", required: true },
    { key: "vehicle_year", label: "Vehicle year", type: "number", required: false },
    { key: "push_start", label: "Push start", type: "boolean", required: false },
  ],
};

const filled = {
  ...emptyDraft(JOB),
  phone: "555-123-4567",
  street: "1 Main St",
  jobTypeId: CAR,
  customFields: { vehicle_make: "Honda" },
};

describe("formProblems", () => {
  it("Given phone, address and job type are empty, when the owner taps Create job, then each is marked Required", () => {
    expect(formProblems(emptyDraft(JOB), undefined)).toEqual({
      phone: "required",
      address: "required",
      jobTypeId: "required",
    });
  });

  it("Given a job type with a required custom field left empty, when checked, then that field is marked Required", () => {
    const draft = { ...filled, customFields: { vehicle_make: "  " } };
    expect(formProblems(draft, carLockout)).toEqual({ "customFields.vehicle_make": "required" });
  });

  it("Given a picked job type that is not in the loaded list, when checked, then the job type is marked", () => {
    expect(formProblems(filled, undefined)).toEqual({ jobTypeId: "jobTypeMissing" });
  });

  it("Given text in a number field, when checked, then that field is marked", () => {
    const draft = { ...filled, customFields: { vehicle_make: "Honda", vehicle_year: "new" } };
    expect(formProblems(draft, carLockout)).toEqual({
      "customFields.vehicle_year": "numberInvalid",
    });
  });

  it("Given a filled form, when checked, then there are no problems", () => {
    expect(formProblems(filled, carLockout)).toEqual({});
  });

  it("Given a phone that is not a US number or a price that is not money, when checked, then each is marked", () => {
    const draft = { ...filled, phone: "12", price: "abc" };
    expect(formProblems(draft, carLockout)).toEqual({
      phone: "phoneInvalid",
      quotedPriceCents: "priceInvalid",
    });
  });
});

describe("lookupPhone", () => {
  it('Given "555-123-4567" or "5551234567", when looked up, then both are the same E.164 number', () => {
    expect(lookupPhone("555-123-4567")).toBe("+15551234567");
    expect(lookupPhone("5551234567")).toBe("+15551234567");
  });

  it("Given a part of a number, when looked up, then there is nothing to look up yet", () => {
    expect(lookupPhone("555123")).toBeNull();
    expect(lookupPhone("")).toBeNull();
  });
});

describe("fillFromCustomer", () => {
  const carla: Customer = {
    id: "0193b6a0-7c00-7000-8000-0000000000f1",
    businessId: BUSINESS,
    phone: "+15551234567",
    name: "Carla",
    pastJobCount: 3,
    lastAddress: "9 Oak Ave",
    email: null,
    company: null,
    properties: [],
  };

  it("Given a known customer, when the phone is typed, then empty name and address fill in", () => {
    const draft = fillFromCustomer({ ...emptyDraft(JOB), phone: "5551234567" }, carla);
    expect([draft.customerName, draft.street]).toEqual(["Carla", "9 Oak Ave"]);
  });

  it("Given name and address were already typed, when the customer is found, then they are kept", () => {
    const draft = fillFromCustomer({ ...filled, customerName: "Carl" }, carla);
    expect([draft.customerName, draft.street]).toEqual(["Carl", "1 Main St"]);
  });
});

describe("toCreateBody", () => {
  it("Given a full draft, when it is sent, then the body has the job id, business, E.164-ready phone, joined address, cents and typed custom fields", () => {
    const draft = {
      ...filled,
      customerName: " Carla ",
      aptNote: "Gate 42",
      urgent: true,
      price: "$150.50",
      leadSource: "google" as const,
      notes: "Blows warm air",
      customFields: { vehicle_make: "Honda", vehicle_year: "2019", push_start: true },
    };
    expect(toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout })).toEqual({
      id: JOB,
      businessId: BUSINESS,
      phone: "+15551234567",
      customerName: "Carla",
      address: "1 Main St · Gate 42",
      jobTypeId: CAR,
      urgent: true,
      quotedPriceCents: 15050,
      leadSource: "google",
      notes: "Blows warm air",
      customFields: { vehicle_make: "Honda", vehicle_year: 2019, push_start: true },
      allowOpenJob: false,
      // B143: the shown length always goes; untouched, the job type's (Car lockout, 30).
      durationMinutes: 30,
    });
  });

  it('Given "555-123-4567" or "5551234567", when sent, then both go as the same E.164 number', () => {
    const send = (phone: string) =>
      toCreateBody({ ...filled, phone }, { businessId: BUSINESS, jobType: carLockout }).phone;
    expect([send("555-123-4567"), send("5551234567")]).toEqual(["+15551234567", "+15551234567"]);
  });

  it("Given the open job warning, when Create anyway is tapped, then it sends allowOpenJob with the same job id", () => {
    const first = toCreateBody(filled, { businessId: BUSINESS, jobType: carLockout });
    const again = toCreateBody(filled, {
      businessId: BUSINESS,
      jobType: carLockout,
      allowOpenJob: true,
    });
    expect([first.allowOpenJob, again.allowOpenJob]).toEqual([false, true]);
    expect(again.id).toBe(first.id);
    expect(again.id).toBe(JOB);
  });

  it("Given empty optional fields, when it is sent, then they are left out", () => {
    const body = toCreateBody(
      { ...filled, customFields: { vehicle_make: "Honda", vehicle_year: " " } },
      { businessId: BUSINESS, jobType: carLockout, allowOpenJob: true },
    );
    expect(body).toEqual({
      id: JOB,
      businessId: BUSINESS,
      phone: "+15551234567",
      address: "1 Main St",
      jobTypeId: CAR,
      urgent: false,
      customFields: { vehicle_make: "Honda" },
      allowOpenJob: true,
      durationMinutes: 30,
    });
  });

  it("Given custom fields of another job type in the draft, when it is sent, then only this type's fields go", () => {
    const draft = { ...filled, customFields: { vehicle_make: "Honda", lock_count: "3" } };
    expect(toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout }).customFields).toEqual(
      { vehicle_make: "Honda" },
    );
  });
});

describe("fieldErrorsFrom", () => {
  it("Given the API refuses fields, when the answer comes back, then each message goes under its field", () => {
    expect(
      fieldErrorsFrom([
        { path: "address", message: "Too long" },
        { path: "customFields.vehicle_make", message: "Must be text" },
        { path: "address", message: "Second message is ignored" },
      ]),
    ).toEqual({ address: "Too long", "customFields.vehicle_make": "Must be text" });
  });

  it("Given no details, when read, then there are no field errors", () => {
    expect(fieldErrorsFrom(undefined)).toEqual({});
  });
});

describe("isBlankDraft", () => {
  it("Given nothing typed, when checked, then the draft is blank; anything typed makes it not blank", () => {
    expect(isBlankDraft(emptyDraft(JOB))).toBe(true);
    expect(isBlankDraft({ ...emptyDraft(JOB), notes: "x" })).toBe(false);
    expect(isBlankDraft({ ...emptyDraft(JOB), urgent: true })).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-14-2355-schedule-time (New job form: When)
const NOW = new Date("2026-12-15T12:00:00.000Z");
const LATER = "2026-12-15T17:00:00.000Z";
const EARLIER = "2026-12-15T11:00:00.000Z";

describe("When", () => {
  it("Given a new form, when it opens, then When is Now and no scheduledAt is sent", () => {
    const draft = emptyDraft(JOB);

    expect(draft.when).toBe("now");
    expect(draft.scheduledAt).toBeNull();
    expect(toCreateBody(filled, { businessId: BUSINESS, jobType: carLockout })).not.toHaveProperty(
      "scheduledAt",
    );
  });

  it("Given a picked time, when the owner taps Create job, then scheduledAt is sent", () => {
    const draft = { ...filled, when: "scheduled" as const, scheduledAt: LATER };

    expect(toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout }).scheduledAt).toBe(
      LATER,
    );
  });

  it("Given Now with a leftover time, when the owner taps Create job, then scheduledAt is not sent", () => {
    const draft = { ...filled, when: "now" as const, scheduledAt: LATER };

    expect(toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout })).not.toHaveProperty(
      "scheduledAt",
    );
  });

  it("Given Pick date & time with no time picked, when the owner taps Create job, then When shows Required", () => {
    const draft = { ...filled, when: "scheduled" as const, scheduledAt: null };

    expect(formProblems(draft, carLockout, NOW)).toEqual({ scheduledAt: "required" });
  });

  it("Given a picked time that has passed, when the owner taps Create job, then When shows Pick a time later than now", () => {
    const draft = { ...filled, when: "scheduled" as const, scheduledAt: EARLIER };

    expect(formProblems(draft, carLockout, NOW)).toEqual({ scheduledAt: "scheduledPast" });
  });

  it("Given a picked time later than now, when checked, then there is no problem", () => {
    const draft = { ...filled, when: "scheduled" as const, scheduledAt: LATER };

    expect(formProblems(draft, carLockout, NOW)).toEqual({});
  });

  it("Given urgent is on, when a time is picked, then both urgent and scheduledAt are sent", () => {
    const draft = { ...filled, urgent: true, when: "scheduled" as const, scheduledAt: LATER };

    expect(toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout })).toMatchObject({
      urgent: true,
      scheduledAt: LATER,
    });
  });

  it("Given a time is picked, when the draft is checked for content, then it is not blank", () => {
    const draft = { ...emptyDraft(JOB), when: "scheduled" as const, scheduledAt: LATER };

    expect(isBlankDraft(draft)).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-15-1740-new-job-picked-place (B207, New job form)
describe("New job sends the picked place", () => {
  const PICKED_STREET = "9 Oak Ave, Austin, TX 78701, USA";
  const PLACE = "fake-9-oak-ave";
  const picked = {
    ...filled,
    street: PICKED_STREET,
    picked: { placeId: PLACE, street: PICKED_STREET },
  };
  const bodyOf = (draft: Parameters<typeof toCreateBody>[0]) =>
    toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout }) as Record<string, unknown>;

  function memoryStorage(): DraftStorage & { values: Map<string, string> } {
    const values = new Map<string, string>();
    return {
      values,
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => {
        values.set(key, value);
      },
      removeItem: async (key) => {
        values.delete(key);
      },
    };
  }

  it("Given the owner picks a suggestion, when the pick resolves, then the draft keeps that `placeId` with the filled street", () => {
    const draft = { ...filled, street: "9 Oak" };

    const next = fillFromPick(draft, { street: PICKED_STREET, placeId: PLACE });

    expect(next.street).toBe(PICKED_STREET);
    expect(next.picked).toEqual({ placeId: PLACE, street: PICKED_STREET });
  });

  it("Given the owner picks the past address row, when it fills the street, then the draft has no `placeId`", () => {
    const draft = picked;

    const next = fillFromPick(draft, { street: "1 Old Rd, Queens", placeId: null });

    expect(next.street).toBe("1 Old Rd, Queens");
    expect(next.picked).toBeNull();
    expect(bodyOf(next)).not.toHaveProperty("placeId");
  });

  it("Given a picked street, when the Create job body is built, then it has `address` and that `placeId`", () => {
    const draft = picked;

    const body = bodyOf(draft);

    expect(body.address).toBe(PICKED_STREET);
    expect(body.placeId).toBe(PLACE);
  });

  it("Given a picked street with an apt note, when the Create job body is built, then it still has the `placeId`", () => {
    const draft = { ...picked, aptNote: "Apt 4B" };

    const body = bodyOf(draft);

    expect(body.address).toBe(`${PICKED_STREET} · Apt 4B`);
    expect(body.placeId).toBe(PLACE);
  });

  it("Given the owner changes the street after a pick, when the Create job body is built, then it has no `placeId`", () => {
    const draft = { ...picked, street: "11 Oak Ave, Austin, TX 78701, USA" };

    const body = bodyOf(draft);

    expect(body.address).toBe("11 Oak Ave, Austin, TX 78701, USA");
    expect(body).not.toHaveProperty("placeId");
  });

  it("Given a picked street with only spaces added around it, when the Create job body is built, then it still has the `placeId` (derived: compared trimmed)", () => {
    const draft = { ...picked, street: `  ${PICKED_STREET} ` };

    const body = bodyOf(draft);

    expect(body.placeId).toBe(PLACE);
  });

  it("Given a typed street with no pick, when the Create job body is built, then it has no `placeId`", () => {
    const draft = { ...filled, street: "9 Oak Ave", picked: null };

    const body = bodyOf(draft);

    expect(emptyDraft(JOB).picked).toBeNull();
    expect(body).not.toHaveProperty("placeId");
  });

  it("Given a draft saved before this change, when it is loaded, then it loads with no pick", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, "0193b6a0-7c00-7000-8000-0000000000a0", BUSINESS);
    const { picked: _picked, ...older } = { ...filled, picked: null };
    await storage.setItem(store.key, JSON.stringify({ savedAt: Date.now(), draft: older }));

    const loaded = await store.load();

    expect(loaded?.street).toBe("1 Main St");
    expect(loaded?.picked).toBeNull();
  });

  it("Given a draft with a pick, when it is saved and loaded again, then the pick is still there", async () => {
    const store = createDraftStore(
      memoryStorage(),
      "0193b6a0-7c00-7000-8000-0000000000a0",
      BUSINESS,
    );
    await store.save(picked);

    const loaded = await store.load();

    expect(loaded?.picked).toEqual({ placeId: PLACE, street: PICKED_STREET });
    expect(bodyOf(loaded ?? picked).placeId).toBe(PLACE);
  });

  it("Given a known customer that fills an empty street, when it fills the form, then the pick is cleared", () => {
    const draft = { ...picked, street: "" };
    const customer = {
      name: "Carla",
      lastAddress: "1 Old Rd, Queens",
      properties: [],
    } as unknown as Customer;

    const next = fillFromCustomer(draft, customer);

    expect(next.street).toBe("1 Old Rd, Queens");
    expect(next.picked).toBeNull();
  });

  it("Given a known customer that keeps the picked street, when it fills the form, then the pick stays (derived)", () => {
    const draft = picked;
    const customer = {
      name: "Carla",
      lastAddress: "1 Old Rd, Queens",
      properties: [],
    } as unknown as Customer;

    const next = fillFromCustomer(draft, customer);

    expect(next.street).toBe(PICKED_STREET);
    expect(next.picked).toEqual({ placeId: PLACE, street: PICKED_STREET });
  });
});

// Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133, New job on the phone)
describe("New job customer email", () => {
  it("Given a new draft, when it is made, then customerEmail is empty", () => {
    const draft = emptyDraft(JOB);

    expect(draft.customerEmail).toBe("");
  });

  it('Given a draft with customerEmail " Dana@Example.com ", when the body is built, then customerEmail is "dana@example.com"', () => {
    const draft = { ...filled, customerEmail: " Dana@Example.com " };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(body.customerEmail).toBe("dana@example.com");
  });

  it("Given a draft with customerEmail empty, when the body is built, then it has no customerEmail", () => {
    const draft = { ...filled, customerEmail: "" };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(body).not.toHaveProperty("customerEmail");
  });

  it('Given a draft with customerEmail "dana@", when the form is checked, then it shows problem emailInvalid at customerEmail and nothing is sent', () => {
    const draft = { ...filled, customerEmail: "dana@" };

    const problems = formProblems(draft, carLockout);

    expect(problems).toEqual({ customerEmail: "emailInvalid" });
  });

  it('Given the New job screen text, when it is read, then the email label is "Email" and the hint is "For a receipt and the review request."', () => {
    const label = t("newJob.email.label");
    const hint = t("newJob.email.hint");

    expect(label).toBe("Email");
    expect(hint).toBe("For a receipt and the review request.");
  });
});

// Spec: agent-os/specs/2026-12-19-0530-per-job-length (B143, design N.1 `209:8351`)
describe("Length on New job", () => {
  const HEATER = "0193b6a0-7c00-7000-8000-0000000000e2";
  const RISER = "0193b6a0-7c00-7000-8000-0000000000e3";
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
  const heaterJob: NewJobDraft = {
    ...emptyDraft(JOB),
    phone: "555-123-4567",
    street: "1 Main St",
    jobTypeId: HEATER,
  };
  const bodyFor = (draft: NewJobDraft, jobType: JobType) =>
    toCreateBody(draft, { businessId: BUSINESS, jobType }) as Record<string, unknown>;
  function memoryStorage(): DraftStorage {
    const values = new Map<string, string>();
    return {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => {
        values.set(key, value);
      },
      removeItem: async (key) => {
        values.delete(key);
      },
    };
  }

  it('Given the owner picks job type Water heater repair (90 min), when the details show, then the Length chips show 1 h, 1 h 30 min, 2 h, 3 h, Other with 1 h 30 min selected and the helper text "Starts from the job type. The calendar, overlap check and reminder use it."', () => {
    const draft = withJobType({ ...heaterJob, jobTypeId: null }, HEATER);

    const chips = lengthChips(draft, waterHeater);

    expect(chips.map((chip) => chip.label)).toEqual(["1 h", "1 h 30 min", "2 h", "3 h", "Other"]);
    expect(chips.filter((chip) => chip.selected).map((chip) => chip.label)).toEqual(["1 h 30 min"]);
    expect(t("newJob.length.helper" as Parameters<typeof t>[0])).toBe(
      "Starts from the job type. The calendar, overlap check and reminder use it.",
    );
  });

  it("Given the owner tapped 2 h, when they pick another job type, then the length goes back to that job type's length", () => {
    const tapped: NewJobDraft = { ...heaterJob, durationMinutes: 120 };

    const picked = withJobType(tapped, CAR);

    expect(draftLength(tapped, waterHeater)).toBe(120);
    expect(picked.jobTypeId).toBe(CAR);
    expect(picked.durationMinutes).toBeNull();
    expect(draftLength(picked, carLockout)).toBe(30);
  });

  it('Given a job type of 45 minutes, when the details show, then Other is selected and shows "45 min"', () => {
    const draft = { ...heaterJob, jobTypeId: RISER };

    const chips = lengthChips(draft, riser);

    const selected = chips.filter((chip) => chip.selected);
    expect(selected).toHaveLength(1);
    expect(selected[0]?.minutes).toBeNull();
    expect(selected[0]?.label).toContain("45 min");
  });

  it("Given the owner taps Other and types 150, when they create the job, then createJob is sent with `durationMinutes` 150", () => {
    const draft: NewJobDraft = { ...heaterJob, durationMinutes: 150 };

    const problems = formProblems(draft, waterHeater);
    const body = bodyFor(draft, waterHeater);

    expect(problems).toEqual({});
    expect(body.durationMinutes).toBe(150);
    expect(lengthChips(draft, waterHeater).find((chip) => chip.selected)?.minutes).toBeNull();
  });

  it("Given the owner taps Other and types 0 or 2000, when they tap Next, then the field shows a problem and nothing is sent", () => {
    const tooShort: NewJobDraft = { ...heaterJob, durationMinutes: 0 };
    const tooLong: NewJobDraft = { ...heaterJob, durationMinutes: 2000 };

    const problems = [formProblems(tooShort, waterHeater), formProblems(tooLong, waterHeater)];

    expect(problems).toEqual([
      { durationMinutes: "lengthInvalid" },
      { durationMinutes: "lengthInvalid" },
    ]);
    expect(t("newJob.problem.lengthInvalid" as Parameters<typeof t>[0])).not.toBe(
      "newJob.problem.lengthInvalid",
    );
  });

  it("Given the owner did not touch Length, when they create the job, then createJob is sent with the job type's length", () => {
    const draft = heaterJob;

    const body = bodyFor(draft, waterHeater);

    expect(emptyDraft(JOB).durationMinutes).toBeNull();
    expect(body.durationMinutes).toBe(90);
  });

  it("Given a draft saved before this change, when it is opened, then it loads with the job type's length", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, "0193b6a0-7c00-7000-8000-0000000000a0", BUSINESS);
    const { durationMinutes: _length, ...older } = { ...heaterJob, durationMinutes: null };
    await storage.setItem(store.key, JSON.stringify({ savedAt: Date.now(), draft: older }));

    const loaded = await store.load();

    expect(loaded?.durationMinutes).toBeNull();
    expect(loaded && draftLength(loaded, waterHeater)).toBe(90);
    expect(loaded && bodyFor(loaded, waterHeater).durationMinutes).toBe(90);
  });
});

// Spec: agent-os/specs/2026-12-23-0035-new-job-price-comma (B492)
describe("New job price", () => {
  const problemsByPrice = (prices: string[]) =>
    Object.fromEntries(
      prices.map((price) => [price, formProblems({ ...filled, price }, carLockout)]),
    );
  const bodyOf = (price: string) =>
    toCreateBody({ ...filled, price }, { businessId: BUSINESS, jobType: carLockout });
  const notAnAmount = { quotedPriceCents: "priceInvalid" };

  it('Given a price with a comma that is not between groups of three ("12,50", "1,25", "1250,000"), when checked, then the price is marked as not an amount', () => {
    const prices = ["12,50", "1,25", "1250,000"];

    const problems = problemsByPrice(prices);

    expect(problems).toEqual({
      "12,50": notAnAmount,
      "1,25": notAnAmount,
      "1250,000": notAnAmount,
    });
  });

  it('Given a price with a space inside or a misplaced "$" ("1 250", "$", "$$45", "45$"), when checked, then the price is marked as not an amount', () => {
    const prices = ["1 250", "$", "$$45", "45$"];

    const problems = problemsByPrice(prices);

    expect(problems).toEqual({
      "1 250": notAnAmount,
      $: notAnAmount,
      $$45: notAnAmount,
      "45$": notAnAmount,
    });
  });

  it('Given "1,250", "$1,250.50", "12.50" or "0", when checked and sent, then there is no problem and the body has 125000, 125050, 1250 or 0 cents', () => {
    const prices = ["1,250", "$1,250.50", "12.50", "0"];

    const problems = problemsByPrice(prices);
    const cents = prices.map((price) => bodyOf(price).quotedPriceCents);

    expect(problems).toEqual({ "1,250": {}, "$1,250.50": {}, "12.50": {}, "0": {} });
    expect(cents).toEqual([125000, 125050, 1250, 0]);
  });

  it("Given a blank price, when checked and sent, then there is no problem and the body has no price", () => {
    const prices = ["", "  "];

    const problems = problemsByPrice(prices);
    const bodies = prices.map(bodyOf);

    expect(problems).toEqual({ "": {}, "  ": {} });
    for (const body of bodies) expect(body).not.toHaveProperty("quotedPriceCents");
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
describe("Job text in the Create job body (B524)", () => {
  it("Given a name, address, apt note and custom text with a tab or line break inside, when the form builds the body, then each is one space and the contract accepts it", () => {
    const draft = {
      ...filled,
      customerName: "Maria\tLopez",
      street: "412 7th Ave\r\nBrooklyn",
      aptNote: "Apt\n\t4B",
      customFields: { vehicle_make: "Honda\tCivic" },
    };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(body).toMatchObject({
      customerName: "Maria Lopez",
      address: "412 7th Ave Brooklyn · Apt 4B",
      customFields: { vehicle_make: "Honda Civic" },
    });
    expect(createJob.body.safeParse(body).error?.issues ?? []).toEqual([]);
  });

  it("Given a picked address with a tab or line break inside, when the form builds the body, then its place is still sent", () => {
    const draft = fillFromPick(filled, { street: "412 7th Ave\n Brooklyn\t", placeId: "place_1" });
    const retyped = { ...draft, street: "412 7th Ave  Brooklyn" };
    const other = { ...draft, street: "9 Oak St" };

    const [body, same, moved] = [draft, retyped, other].map((one) =>
      toCreateBody({ ...one, aptNote: "" }, { businessId: BUSINESS, jobType: carLockout }),
    );

    expect(body).toMatchObject({ address: "412 7th Ave  Brooklyn", placeId: "place_1" });
    expect(same?.placeId).toBe("place_1");
    expect(moved).not.toHaveProperty("placeId");
  });

  it("Given a name, apt note and custom text of control characters only, when the form builds the body, then they are left out", () => {
    const draft = {
      ...filled,
      customerName: "\u0000",
      street: "9 Oak St",
      aptNote: "\u0007",
      customFields: { vehicle_make: "\u0000" },
    };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(body).not.toHaveProperty("customerName");
    expect(body).toMatchObject({ address: "9 Oak St", customFields: {} });
  });

  it("Given notes of two lines, when the form builds the body, then both lines stay", () => {
    const draft = {
      ...filled,
      notes: "Gate 42\nDog in the yard",
    };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(createJob.body.parse(body).notes).toBe("Gate 42\nDog in the yard");
  });

  it("Given notes with an invisible control character and half an emoji, when the form builds the body, then they are gone, tabs and lines stay, and the contract accepts it", () => {
    const draft = { ...filled, notes: "Gate\u000042\tleft\r\nDog in the yard \ud83d" };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(body.notes).toBe("Gate 42\tleft\nDog in the yard");
    expect(createJob.body.safeParse(body).success).toBe(true);
  });

  it("Given notes of control characters only, when the form builds the body, then they are left out", () => {
    const draft = { ...filled, notes: "\u0000\u0007" };

    const body = toCreateBody(draft, { businessId: BUSINESS, jobType: carLockout });

    expect(body).not.toHaveProperty("notes");
  });
});
