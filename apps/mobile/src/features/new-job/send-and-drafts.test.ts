// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379): Sending and drafts.
// Assumed, beside the names in when-and-who.test.ts:
//   draft-saver.ts: draftWords(saveFailed) -> { titleEnd, problem }: "Draft saved" by the title, the failure over the button
//   assign.ts: draftOnOpen(draft, { customer, randomBytes, ... }): the new job id comes from `randomBytes`
//     (the hook must pass expo-crypto's getRandomBytes: the phone has no global crypto)
import type { ApiResult } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { draftOnOpen } from "./assign";
import { createDispatchFlow } from "./dispatch-flow";
import { createDraftSaver, draftWords } from "./draft-saver";
import { createDraftStore } from "./draft-store";
import {
  A,
  assigned,
  board,
  created,
  DANI,
  fakeCall,
  filled,
  hasOpenJob,
  JOB,
  LOCKOUT,
  lockout,
  MIKE,
  memoryStorage,
  OWNER,
  offered,
  offline,
  sarah,
  TWO_PM,
} from "./fake-new-job";
import {
  emptyDraft,
  fillFromCustomer,
  formProblems,
  markSent,
  type NewJobDraft,
  withPhone,
} from "./form";
import { offersNote, offersStateOf } from "./offers-state";
import { mainButton, sendTo, whoLinks, whoOptions } from "./who";

const can = { canAssign: true, canAccept: true, canList: true };
const view = (draft: NewJobDraft) => ({ draft, can, techs: board });
const mike = { id: MIKE, name: "Mike Tan" };

const flowOf = (api: ReturnType<typeof fakeCall>) =>
  createDispatchFlow({ call: api.call, newKey: () => "key", businessId: A, selfId: OWNER });
const jobFor = (draft: NewJobDraft) => ({ jobType: lockout, can, ...sendTo(view(draft)) });

/** Every field of the form filled in. */
const full: NewJobDraft = {
  ...emptyDraft(JOB),
  phone: "512-201-4410",
  customerName: " Sarah Miller ",
  customerEmail: "sarah@example.com",
  street: "12 Oak St, Austin",
  picked: { placeId: "place_1", street: "12 Oak St, Austin" },
  aptNote: "Gate 42",
  jobTypeId: LOCKOUT,
  durationMinutes: 90,
  customFields: { door: "Front", floors: "2" },
  urgent: true,
  price: "$180.50",
  leadSource: "yelp",
  notes: "Dog in the yard",
  when: "scheduled",
  scheduledAt: TWO_PM,
};

describe("Sending and drafts", () => {
  it("Given drafts saved before this change with Send to all, Pick techs, a kept tech, I'll take it and a picked time, then each opens with everything typed, as All free techs, Pick a few techs, One tech, Me and Pick a day", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OWNER, A);
    const olds = [
      { ...full, who: "all" },
      { ...full, who: "pick" },
      { ...full, who: "assign", assignTo: mike },
      { ...full, who: "self" },
    ];
    // As the last build wrote them, not through today's `save`.
    const reopen = async (draft: object) => {
      storage.values.set(store.key, JSON.stringify({ savedAt: Date.now(), draft }));
      return (await store.load()) as NewJobDraft;
    };

    const opened: NewJobDraft[] = [];
    for (const old of olds) opened.push(await reopen(old));
    const names = opened.flatMap((draft) =>
      [...whoOptions(view(draft)), ...whoLinks(view(draft))]
        .filter((one) => one.selected)
        .map((one) => one.label),
    );

    expect(opened).toEqual(olds);
    expect(names).toEqual(["All free techs", "Pick a few techs", "One tech", "Me"]);
    expect(opened.map((draft) => [draft.when, draft.scheduledAt])).toEqual(
      olds.map(() => ["scheduled", TWO_PM]),
    );
  });

  it("Given a draft with Later today or Decide later, when it is saved and loaded, then it is the same draft", async () => {
    const store = createDraftStore(memoryStorage(), OWNER, A);
    const drafts = [filled({ when: "today", scheduledAt: TWO_PM }), filled({ who: "none" })];

    const back: (NewJobDraft | null)[] = [];
    for (const draft of drafts) {
      await store.save(draft);
      back.push(await store.load());
    }

    expect(back).toEqual(drafts);
  });

  it.each(["scheduled", "today"] as const)(
    "Given every field of the form filled in, when it is sent, then the `createJob` body is the same as before this change (%s)",
    async (when) => {
      const api = fakeCall({ createJob: [created] });
      const draft: NewJobDraft = { ...full, when, who: "none" };

      await flowOf(api).send(draft, jobFor(draft));

      expect(api.bodies("createJob")).toEqual([
        {
          id: JOB,
          businessId: A,
          phone: "+15122014410",
          customerName: "Sarah Miller",
          customerEmail: "sarah@example.com",
          address: "12 Oak St, Austin · Gate 42",
          placeId: "place_1",
          jobTypeId: LOCKOUT,
          urgent: true,
          scheduledAt: TWO_PM,
          quotedPriceCents: 18050,
          leadSource: "yelp",
          notes: "Dog in the yard",
          customFields: { door: "Front", floors: 2 },
          durationMinutes: 90,
          allowOpenJob: false,
        },
      ]);
    },
  );

  it('Given phone, address or job type is empty, when the main button is pressed, then each shows "Required" and nothing is sent', () => {
    const empty = emptyDraft(JOB);

    const button = mainButton(view(empty));
    const problems = formProblems(empty, undefined);

    // The button can be pressed; the hook sends nothing while there is a problem.
    expect(button.disabled).toBe(false);
    expect(problems).toEqual({ phone: "required", address: "required", jobTypeId: "required" });
    expect(t("newJob.problem.required")).toBe("Required");
  });

  it("Given no connection, then everything typed is still there and the same job id is sent on the next try", async () => {
    const api = fakeCall({ createJob: [offline, created], sendOffers: [offered(2)] });
    const store = createDraftStore(memoryStorage(), OWNER, A);
    const flow = flowOf(api);
    const draft = filled({ notes: "Dog", when: "today", scheduledAt: TWO_PM });
    await store.save(draft);

    const first = await flow.send(draft, jobFor(draft));
    const kept = await store.load();
    const second = await flow.send(draft, jobFor(draft));

    expect(first).toEqual({ kind: "offline" });
    expect(kept).toEqual(draft);
    expect(second.kind).toBe("offers_sent");
    expect(api.bodies("createJob").map((body) => body?.id)).toEqual([JOB, JOB]);
  });

  it("Given the job was made and the offer or the assign got no answer, when Try again is pressed, then only that step is sent again with the same techs, never a second `createJob`", async () => {
    const offerApi = fakeCall({ createJob: [created], sendOffers: [offline, offered(2)] });
    const laterApi = fakeCall({ createJob: [created], sendOffers: [offline, offered(2)] });
    const assignApi = fakeCall({ createJob: [created], assignJob: [offline, assigned] });
    const sendTwice = async (api: ReturnType<typeof fakeCall>, draft: NewJobDraft) => {
      const flow = flowOf(api);
      const first = await flow.send(draft, jobFor(draft));
      return [first.kind, (await flow.tryAgain()).kind];
    };

    const offer = await sendTwice(offerApi, filled());
    const later = await sendTwice(laterApi, filled({ when: "today", scheduledAt: TWO_PM }));
    const assign = await sendTwice(assignApi, filled({ who: "assign", assignTo: mike }));

    const same = { businessId: A, techIds: [MIKE, DANI], only: "taking_offers" };
    const mikes = { businessId: A, techId: MIKE, allowOverlap: false };
    expect([offer, later, assign]).toEqual([
      ["offers_offline", "offers_sent"],
      ["offers_offline", "offers_sent"],
      ["assign_offline", "created"],
    ]);
    expect(offerApi.routes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
    expect(offerApi.bodies("sendOffers")).toEqual([same, same]);
    expect(laterApi.bodies("sendOffers")).toEqual([
      { businessId: A, only: "free" },
      { businessId: A, only: "free" },
    ]);
    expect(assignApi.bodies("createJob")).toHaveLength(1);
    expect(assignApi.bodies("assignJob")).toEqual([mikes, mikes]);
  });

  it("Given the job was made and the offers were refused (400) with Pick techs closed, then the form says so with Try again, and it sends only the offers", async () => {
    const refused: ApiResult<unknown> = {
      ok: false,
      status: 400,
      error: { code: "validation_failed", message: "Mike can't take jobs here" },
    };
    const api = fakeCall({ createJob: [created], sendOffers: [refused, offered(2)] });
    const flow = flowOf(api);

    const first = await flow.send(filled(), jobFor(filled()));
    const state = offersStateOf(first);
    const again = await flow.tryAgain();

    expect(state && offersNote(state)).toEqual({
      text: "The job was created, but the offers didn't go out. Mike can't take jobs here",
      canRetry: true,
    });
    expect(again.kind).toBe("offers_sent");
    expect(api.routes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
  });

  it("Given an answer to the offers, then only one that did not go out has words, and Try again is not offered when no tech is available", () => {
    const failed = {
      kind: "offers_failed",
      error: { code: "x_new", message: "Try later" },
    } as const;

    const states = [failed, { kind: "offers_offline" }, { kind: "no_techs" }] as const;
    const notes = states.map((one) => {
      const state = offersStateOf(one);
      return state && offersNote(state);
    });

    expect(notes).toEqual([
      { text: "The job was created, but the offers didn't go out. Try later", canRetry: true },
      { text: t("newJob.offers.offline"), canRetry: true },
      { text: t("newJob.offers.noTechs"), canRetry: false },
    ]);
    expect(offersStateOf({ kind: "created" })).toBeNull();
  });

  describe("another customer's number typed over the first", () => {
    const randomBytes = (n: number) => new Uint8Array(n).fill(7);
    const ofSarah = fillFromCustomer(
      { ...emptyDraft(JOB), phone: "512-201-4410", aptNote: "Gate 42", notes: "Dog" },
      sarah,
    );

    it("Given a known customer filled in the name and address, when another number is typed, then both and the apt note of that address go, and the rest stays", () => {
      const half = withPhone(ofSarah, "(512) 201-44", { known: sarah, randomBytes });
      const other = withPhone(half, "718-555-0142", { known: sarah, randomBytes });

      // Half a number may still become the same one.
      expect(half).toEqual({ ...ofSarah, phone: "(512) 201-44" });
      expect(withPhone(half, "5122014410", { known: sarah, randomBytes })).toEqual({
        ...ofSarah,
        phone: "5122014410",
      });
      expect(other).toEqual({
        ...ofSarah,
        phone: "718-555-0142",
        customerName: "",
        street: "",
        aptNote: "",
      });
    });

    it("Given a name or address the owner typed, when another number is typed, then it stays, with its apt note", () => {
      const typed = { ...ofSarah, customerName: "Sara's mom", street: "9 Elm St" };

      const other = withPhone(typed, "718-555-0142", { known: sarah, randomBytes });

      expect(other).toEqual({ ...typed, phone: "718-555-0142" });
    });

    it("Given a send with no answer, when another customer's number is typed, then the next send has a new job id; the same number keeps it, also after the draft was saved and loaded", async () => {
      const store = createDraftStore(memoryStorage(), OWNER, A);
      await store.save(markSent(filled()));
      const sent = (await store.load()) as NewJobDraft;

      const same = withPhone(sent, "512-201-4410", { known: null, randomBytes });
      const other = withPhone(sent, "718-555-0142", { known: null, randomBytes });
      const unsent = withPhone(filled(), "718-555-0142", { known: null, randomBytes });

      expect([same.id, unsent.id]).toEqual([JOB, JOB]);
      expect(other.id).toMatch(/070707070707$/);
      expect(other.sentFor).toBeNull();
    });

    it("Given a send with no answer and the phone emptied, when New job opens from a customer's card, then the job id is new", () => {
      const sent = { ...markSent(filled()), phone: "" };
      const card = { businessId: A, phone: "+17185550142" };

      const draft = draftOnOpen(sent, { canAssign: true, customer: card, randomBytes });

      expect(draft.id).not.toBe(JOB);
      expect(draft.sentFor).toBeNull();
    });
  });

  it("Given an open job for that customer, then the warning shows and Create anyway sends the same job id with `allowOpenJob`", async () => {
    const api = fakeCall({ createJob: [hasOpenJob, created], sendOffers: [offered(2)] });
    const flow = flowOf(api);
    const draft = filled();

    const warned = await flow.send(draft, jobFor(draft));
    await flow.send(draft, { ...jobFor(draft), allowOpenJob: true });

    expect(warned).toEqual({ kind: "open_job" });
    expect(api.bodies("createJob").map((body) => [body?.id, body?.allowOpenJob])).toEqual([
      [JOB, false],
      [JOB, true],
    ]);
    expect(api.bodies("sendOffers")).toEqual([
      { businessId: A, techIds: [MIKE, DANI], only: "taking_offers" },
    ]);
  });

  it('Given the phone refused to save the draft, then "We couldn\'t save the draft on this phone." shows and "Draft saved" does not', async () => {
    const refuses = createDraftSaver({
      save: async () => {
        throw new Error("keychain locked");
      },
      clear: async () => undefined,
    });

    const saved = await refuses.save(filled());

    expect(draftWords(!saved)).toEqual({
      titleEnd: undefined,
      problem: "We couldn't save the draft on this phone.",
    });
    expect(draftWords(false)).toEqual({ titleEnd: "Draft saved", problem: null });
  });
});

describe("New job from a customer card over a saved draft", () => {
  const saved: NewJobDraft = { ...full, who: "assign", assignTo: mike };
  const open = {
    canAssign: true,
    canAccept: true,
    selfId: OWNER,
    randomBytes: (n: number) => new Uint8Array(n).fill(7),
  };

  it("Given a saved draft, when New job opens from another customer's card, then their phone, name and address are in, the apt note, email, notes, price, custom fields, source and Urgent are empty, the job id is new, and job type, When and Who gets it stay", () => {
    const tom = {
      businessId: A,
      phone: "+17185550142",
      name: "Tom Becker",
      address: "88 Bay Ridge Pkwy, Brooklyn",
    };

    const draft = draftOnOpen(saved, { ...open, customer: tom });

    expect(draft).toMatchObject({
      phone: tom.phone,
      customerName: tom.name,
      street: tom.address,
      picked: null,
      aptNote: "",
      customerEmail: "",
      notes: "",
      price: "",
      customFields: {},
      leadSource: null,
      urgent: false,
      jobTypeId: LOCKOUT,
      when: "scheduled",
      scheduledAt: TWO_PM,
      who: "assign",
      assignTo: mike,
    });
    expect(draft.id).not.toBe(JOB);
    // From the given bytes, never the phone's missing global crypto.
    expect(draft.id).toMatch(/070707070707$/);
  });

  it("Given the same, when the card is of the number in the draft, then everything typed and the job id stay", () => {
    // Typed as "512-201-4410", the card has E.164.
    const card = {
      businessId: A,
      phone: sarah.phone,
      name: "Sarah M.",
      address: sarah.lastAddress ?? "",
    };

    const draft = draftOnOpen(saved, { ...open, customer: card });

    expect(draft).toEqual(saved);
  });
});
