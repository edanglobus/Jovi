// Spec: agent-os/specs/2026-12-15-0715-new-job-prefill (B84, "New job filled from the customer",
// "Permissions"). No component runner: these test the logic New job calls when it opens.
import { type ApiResult, type CustomerLookup, type JobType, typedPhone } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createAssignFlow, customerFromParams, draftFromCustomer, draftOnOpen } from "./assign";
import { customerNote } from "./customer-chip";
import { phoneFieldText } from "./customer-search";
import { createDraftStore, type DraftStorage } from "./draft-store";
import { emptyDraft, fillFromCustomer, lookupPhone, type NewJobDraft } from "./form";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS_A = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const TOM = "0193b6a0-7c00-7000-8000-0000000000f1";
const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
const TOM_PHONE = "+17185550142";
const TOM_ADDRESS = "88 Bay Ridge Pkwy, Brooklyn";

const tomParams = {
  businessId: BUSINESS_A,
  phone: TOM_PHONE,
  name: "Tom Becker",
  address: TOM_ADDRESS,
};

const lockout: JobType = {
  id: LOCKOUT,
  key: "lockout",
  name: "Lockout",
  icon: "key",
  durationMinutes: 60,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
};

const savedDraft: NewJobDraft = {
  ...emptyDraft(JOB),
  phone: "555-123-4567",
  customerName: "Carla",
  street: "9 Oak Ave",
  aptNote: "Apt 4B",
  jobTypeId: LOCKOUT,
  notes: "Gate code 1234",
};

const created: ApiResult<unknown> = { ok: true, value: { job: { id: JOB }, customer: null } };
const openJob: ApiResult<unknown> = {
  ok: false,
  status: 409,
  error: { code: "open_job_exists", message: "This phone has an open job" },
};

interface Sent {
  route: string;
  input: { body?: Record<string, unknown> };
}

/** A fake `api.call`: records each call and answers from the queue, by route id. */
function fakeCall(answers: Record<string, ApiResult<unknown>[]>) {
  const sent: Sent[] = [];
  const call = async (route: { id: string }, input: Sent["input"]) => {
    sent.push({ route: route.id, input });
    const next = answers[route.id]?.shift();
    if (!next) throw new Error(`no answer queued for ${route.id}`);
    return next;
  };
  return { call, sent };
}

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

describe("New job filled from the customer", () => {
  it('Given no saved draft, when New job opens from Tom\'s card, then phone is Tom\'s phone, name is "Tom Becker", address is "88 Bay Ridge Pkwy, Brooklyn" and every other field is as in a new draft', () => {
    const fresh = emptyDraft(JOB);

    const draft = draftOnOpen(fresh, { customer: tomParams, canAssign: true });

    const { phone, customerName, street, ...rest } = draft;
    const { phone: _p, customerName: _n, street: _s, ...emptyRest } = fresh;
    expect(lookupPhone(phone)).toBe(TOM_PHONE);
    expect(customerName).toBe("Tom Becker");
    expect(street).toBe(TOM_ADDRESS);
    expect(rest).toEqual(emptyRest);
  });

  it("Given a card's phone or the last 4 digits, then the Phone field shows them as people write them", () => {
    expect(draftFromCustomer(emptyDraft(JOB), tomParams).phone).toBe(typedPhone(TOM_PHONE));
    expect(typedPhone(TOM_PHONE)).not.toContain("+");
    expect(["020", "0201", "20255", "2025550201"].map(phoneFieldText)).toEqual([
      "020",
      "0201",
      "202-55",
      "202-555-0201",
    ]);
  });

  it("Given a customer with no name and no last address, when New job opens from the card, then phone is the customer's and name and address are empty", () => {
    const unnamed = { businessId: BUSINESS_A, phone: TOM_PHONE };

    const draft = draftFromCustomer(emptyDraft(JOB), unnamed);

    expect(lookupPhone(draft.phone)).toBe(TOM_PHONE);
    expect(draft.customerName).toBe("");
    expect(draft.street).toBe("");
  });

  it("Given a saved draft with another phone, name, address, apt note, job type and notes, when New job opens from Tom's card, then phone, name and address are Tom's, the apt note and notes are empty and the job type stays", () => {
    const saved = savedDraft;

    const draft = draftFromCustomer(saved, tomParams);

    expect(lookupPhone(draft.phone)).toBe(TOM_PHONE);
    expect(draft).toMatchObject({
      customerName: "Tom Becker",
      street: TOM_ADDRESS,
      aptNote: "",
      jobTypeId: LOCKOUT,
      notes: "",
    });
  });

  it("Given New job opened from Tom's card, when the lookup answers for Tom's phone, then name and address stay Tom's and the chip shows his past job count and last amount", () => {
    const opened = draftOnOpen(emptyDraft(JOB), { customer: tomParams, canAssign: true });
    const answer: CustomerLookup = {
      id: TOM,
      businessId: BUSINESS_A,
      phone: TOM_PHONE,
      name: "Thomas Becker",
      pastJobCount: 3,
      lastAddress: "1 Old Rd, Queens",
      email: null,
      company: null,
      properties: [],
      lastJobAmountCents: 18000,
    };

    const draft = fillFromCustomer(opened, answer);

    expect(lookupPhone(opened.phone)).toBe(TOM_PHONE);
    expect([draft.customerName, draft.street]).toEqual(["Tom Becker", TOM_ADDRESS]);
    expect(customerNote(answer)).toBe("3 past jobs, last $180");
  });

  it("Given Tom already has an open job, when the owner taps Create job, then the open job warning shows and the owner can still continue (unchanged, B12)", async () => {
    const api = fakeCall({ createJob: [openJob, created] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS_A });
    const draft = { ...draftFromCustomer(emptyDraft(JOB), tomParams), jobTypeId: LOCKOUT };

    const first = await flow.create(draft, { jobType: lockout });
    const anyway = await flow.create(draft, { jobType: lockout, allowOpenJob: true });

    expect(first).toEqual({ kind: "open_job" });
    expect(anyway).toEqual({ kind: "created" });
    expect(api.sent[1]?.input.body).toMatchObject({ allowOpenJob: true });
  });

  it('Given New job opened from the card and then closed without sending, when New job opens again from "+", then the draft comes back with Tom\'s phone, name and address', async () => {
    const store = createDraftStore(memoryStorage(), OLIVE, BUSINESS_A);
    const fromCard = draftOnOpen(emptyDraft(JOB), { customer: tomParams, canAssign: true });
    await store.save(fromCard);

    const loaded = await store.load();
    const fromPlus = draftOnOpen(loaded ?? emptyDraft(JOB), { canAssign: true });

    expect(lookupPhone(fromPlus.phone)).toBe(TOM_PHONE);
    expect(fromPlus.customerName).toBe("Tom Becker");
    expect(fromPlus.street).toBe(TOM_ADDRESS);
  });
});

describe("Permissions on New job from a customer card", () => {
  it("Given a person in businesses A and B with `job.create` in both, when they tap New job on a card of business B, then New job opens for business B with B's own draft and Create job names business B", async () => {
    const businesses = { [BUSINESS_A]: ["job.create"], [BUSINESS_B]: ["job.create"] };
    const storage = memoryStorage();
    await createDraftStore(storage, OLIVE, BUSINESS_A).save(savedDraft);
    const api = fakeCall({ createJob: [created] });

    const customer = customerFromParams({ ...tomParams, businessId: BUSINESS_B }, businesses);
    const bDraft = await createDraftStore(storage, OLIVE, BUSINESS_B).load();
    const draft = draftOnOpen(bDraft ?? emptyDraft(JOB), { customer, canAssign: true });
    const flow = createAssignFlow({ call: api.call, businessId: customer?.businessId ?? "" });
    await flow.create({ ...draft, jobTypeId: LOCKOUT }, { jobType: lockout });

    expect(customer?.businessId).toBe(BUSINESS_B);
    expect(bDraft).toBeNull();
    expect(draft.notes).toBe("");
    expect(lookupPhone(draft.phone)).toBe(TOM_PHONE);
    expect(api.sent[0]?.input.body?.businessId).toBe(BUSINESS_B);
  });

  it("Given route params naming a business where the person has no `job.create`, when New job opens, then the customer's phone, name and address are not put in the draft", () => {
    const businesses = { [BUSINESS_A]: ["job.create"], [BUSINESS_B]: ["customer.view"] };

    const customer = customerFromParams({ ...tomParams, businessId: BUSINESS_B }, businesses);
    const draft = draftOnOpen(emptyDraft(JOB), { customer, canAssign: true });

    expect(customer).toBeUndefined();
    expect(draft).toEqual(emptyDraft(JOB));
    expect(customerFromParams({ ...tomParams, businessId: BUSINESS_A }, businesses)).toEqual(
      tomParams,
    );
    expect(customerFromParams({ businessId: BUSINESS_A }, businesses)).toBeUndefined();
  });
});

// Spec: agent-os/specs/2026-12-15-1740-new-job-picked-place (B207, New job form)
describe("New job pick when a customer or slot fills the form", () => {
  const PICKED_STREET = "9 Oak Ave, Austin, TX 78701, USA";
  const pickedDraft = {
    ...savedDraft,
    street: PICKED_STREET,
    picked: { placeId: "fake-9-oak-ave", street: PICKED_STREET },
  } as NewJobDraft;
  const slot = { businessId: BUSINESS_A, scheduledAt: "2026-12-16T15:00:00.000Z" };

  it("Given a known customer that changes the street, when it fills the form from the card, then the pick is cleared", () => {
    const draft = pickedDraft;

    const next = draftFromCustomer(draft, tomParams);

    expect(next.street).toBe(TOM_ADDRESS);
    expect(next.picked).toBeNull();
  });

  it("Given a calendar slot opened with a customer that changes the street, when it fills the form, then the pick is cleared", () => {
    const draft = pickedDraft;

    const next = draftOnOpen(draft, { customer: tomParams, slot, canAssign: true });

    expect(next.street).toBe(TOM_ADDRESS);
    expect(next.picked).toBeNull();
  });

  it("Given a calendar slot that does not change the street, when it fills the form, then the pick stays (derived)", () => {
    const draft = pickedDraft;

    const next = draftOnOpen(draft, { slot, canAssign: true });

    expect(next.street).toBe(PICKED_STREET);
    expect(next.picked).toEqual({ placeId: "fake-9-oak-ave", street: PICKED_STREET });
  });
});
