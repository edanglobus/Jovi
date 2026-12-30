// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job (B436): the way in, who the job is for, the form,
// the draft, permissions and New job as before. The assumed doors are listed in ./fake-add-job.ts.
import type { BusinessActions } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../../i18n";
import { en } from "../../i18n/en";
import type { Screen } from "../../testing/fake-screen";
import { mount } from "../../testing/fake-screen";
import { createDraftStore, DRAFT_MAX_AGE_MS } from "./draft-store";
import {
  A,
  AVI,
  addButton,
  B,
  BRIGHT,
  C,
  COAST,
  closeSheet as closeAddJob,
  DANI,
  fake,
  fillJob,
  MIKE,
  NOW,
  OWNS,
  offline,
  openSheet as openAddJob,
  PHONE,
  refused,
  resetPhone,
  TECH,
} from "./fake-add-job";
import { LOCKOUT } from "./fake-new-job";
import { emptyDraft } from "./form";
import { newJobAction } from "./new-job-action";
import { afterRefusal, afterUndo, settledPick, withBusiness } from "./own-job";

vi.mock("react", async () => (await import("../../testing/fake-screen")).react);
vi.mock(
  "@tanstack/react-query",
  async () => (await import("../../testing/fake-screen")).reactQuery,
);
vi.mock("@jovi/ui", async () => (await import("../../testing/fake-screen")).ui);
vi.mock("react-native", async () => (await import("../../testing/fake-screen")).reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../testing/fake-screen")).safeArea,
);
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("./fake-add-job")).auth);
vi.mock("../shell", async () => (await import("./fake-add-job")).shell);
vi.mock("../my-schedule", async () => (await import("./fake-add-job")).mySchedule);
vi.mock("expo-router", async () => (await import("./fake-add-job")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-add-job")).expoCrypto);
vi.mock("./components/TimePicker", async () => (await import("./fake-add-job")).timePicker);

/** Moves the fake clock by nothing, so answers on their way land. */
const tick = () => vi.advanceTimersByTimeAsync(0);
const openSheet = () => openAddJob(tick);
/** Closes the sheet, then lets the draft be saved. */
const closeSheet = async (screen: Screen) => {
  await closeAddJob(screen);
  await vi.advanceTimersByTimeAsync(600);
};

const PICK_FIRST = "Pick a business first";
const LENGTH = t("newJob.length.title");
const WHO = t("newJob.whoGetsIt");
const PHONE_FIELD = t("newJob.phone");
const retry = t("newJob.retry");

function fakeRouter() {
  const opened: string[] = [];
  return { opened, navigate: (href: string) => void opened.push(href) };
}
/** Where each word stands on screen, to check the order. */
const places = (words: string[], wanted: string[]) => wanted.map((word) => words.indexOf(word));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  resetPhone();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("way in", () => {
  it('Given a tech who works for a business, then the "+" is there, says "Add a job" and opens `/add-job`', () => {
    const router = fakeRouter();

    const action = newJobAction({ [B]: TECH }, router as never);
    action?.onPress();

    expect(action).toMatchObject({ label: "Add a job", icon: "plus" });
    expect(router.opened).toEqual(["/add-job"]);
  });

  it('Given a person with `job.create` in any business, also one who works for another, then the "+" opens New job as today', () => {
    const router = fakeRouter();

    const action = newJobAction({ [A]: TECH, [B]: OWNS }, router as never);
    action?.onPress();

    expect(action?.label).toBe("New job");
    expect(router.opened).toEqual(["/new-job"]);
  });

  it('Given a person with neither action, then there is no "+"', () => {
    const businesses: BusinessActions = { [B]: ["job.accept", "job.close"] };

    const action = newJobAction(businesses, fakeRouter() as never);

    expect(action).toBeNull();
  });
});

describe("who is it for", () => {
  it("Given a tech of B and C, then the form asks who the job is for, nothing is picked, and it can't be sent before they pick (parent)", async () => {
    const screen = await openSheet();

    await screen.press(PICK_FIRST);

    expect(screen.words()).toEqual(expect.arrayContaining(["Who is this job for?", BRIGHT, COAST]));
    expect(screen.isOff(PICK_FIRST)).toBe(true);
    expect(fake.calls("addOwnJob")).toEqual([]);
  });

  it("Given a tech of B only, then the form names B and does not ask (parent)", async () => {
    fake.signIn(DANI, { [B]: TECH });
    fake.only(B);

    const screen = await openSheet();

    expect(screen.words()).toEqual(expect.arrayContaining(["This job is for", BRIGHT]));
    expect(screen.words()).not.toContain("Who is this job for?");
    expect(screen.words()).not.toContain("Change");
    expect(screen.words()).toContain(addButton());
  });

  it('Given no business is picked, then there are no job types and the button says "Pick a business first" (parent)', async () => {
    const screen = await openSheet();

    expect(screen.words()).not.toContain("Lockout");
    expect(screen.words()).not.toContain("Rekey");
    expect(screen.isOff(PICK_FIRST)).toBe(true);
  });

  it("Given a business is picked, then its name is on the form, the button, the job and the close screen (parent)", async () => {
    // The job page and the close screen: ../tech-job/business-name.test.ts.
    const screen = await openSheet();

    await screen.press(BRIGHT);

    expect(screen.words()).toEqual(expect.arrayContaining([BRIGHT, "Change", addButton()]));
    expect(screen.words()).not.toContain(COAST);
    await screen.press("Change");
    expect(screen.words()).toEqual(expect.arrayContaining([BRIGHT, COAST]));
  });

  it("Given a person who owns A and works for B and C, then A is not in the list", async () => {
    fake.signIn(DANI, { [A]: OWNS, [B]: TECH, [C]: TECH });
    fake.work([
      { id: A, name: AVI, timeZone: "America/Chicago" },
      { id: B, name: BRIGHT, timeZone: "America/New_York" },
      { id: C, name: COAST, timeZone: "America/Los_Angeles" },
    ]);

    const screen = await openSheet();

    expect(screen.words()).toEqual(expect.arrayContaining([BRIGHT, COAST]));
    expect(screen.words()).not.toContain(AVI);
  });

  it("Given a business in the token that the schedule's answer doesn't have, then it is not in the list", async () => {
    fake.only(B);

    const screen = await openSheet();

    expect(screen.words()).toContain(BRIGHT);
    expect(screen.words()).not.toContain(COAST);
    expect(screen.words()).not.toContain("Who is this job for?");
  });

  it("Given a pick, when another business is picked, then phone, name, address, price, notes and email stay, and job type and custom fields go", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press("Add price or email");
    await screen.type(t("newJob.price"), "185");
    await screen.type(t("newJob.notes"), "Dog in the yard");
    await screen.type(t("newJob.email.label"), "sarah@example.com");

    await screen.press("Change");
    await screen.press(COAST);

    const kept = [PHONE_FIELD, "Name", "Address", t("newJob.price"), t("newJob.notes")];
    expect(kept.map((label) => screen.value(label))).toEqual([
      PHONE,
      "Sarah Miller",
      "12 Oak St",
      "185",
      "Dog in the yard",
    ]);
    expect(screen.value(t("newJob.email.label"))).toBe("sarah@example.com");
    expect(screen.words()).not.toContain("Lockout");
    expect(screen.value("Door")).toBeUndefined();
    await screen.press("Rekey");
    await screen.press(addButton(COAST));
    expect(fake.bodies("addOwnJob")).toMatchObject([{ businessId: C, customFields: {} }]);
  });

  it("Given 5:15 PM picked for a business in New York, when one in Los Angeles is picked, then the time is 5:15 PM there", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press(t("newJob.when.today"));
    await fake.pickTime(screen, "today", 17, 15);

    await screen.press("Change");
    await screen.press(COAST);
    await screen.press("Rekey");
    await screen.press(addButton(COAST));

    expect(fake.bodies("addOwnJob")).toMatchObject([{ scheduledAt: "2026-12-25T01:15:00.000Z" }]);
  });

  it("Given no business is picked, when Later today or Pick a day is pressed, then no picker opens and a line says to pick a business first", async () => {
    const screen = await openSheet();
    const lines: boolean[] = [];

    for (const choice of [t("newJob.when.today"), t("newJob.when.scheduled")]) {
      await screen.press(choice);
      lines.push(screen.words().some((word) => /business/i.test(word) && /time zone/i.test(word)));
    }

    expect(fake.pickers).toEqual([]);
    expect(lines).toEqual([true, true]);
  });

  it.each([
    ["loading", "loading"],
    ["failed", "failed"],
    ["no network", "offline"],
  ])(
    "Given the businesses are loading, failed or there is no network, then that part says so with Try again, the other fields still take text, and the button is off (%s)",
    async (_name, state) => {
      fake.work(undefined, state);
      const screen = await openSheet();

      await screen.type(PHONE_FIELD, PHONE);
      await screen.type("Address", "12 Oak St");
      await screen.press(retry);

      expect(screen.value(PHONE_FIELD)).toBe(PHONE);
      expect(screen.value("Address")).toBe("12 Oak St");
      expect(fake.workRefetches).toBeGreaterThan(0);
      expect(screen.words()).not.toContain(BRIGHT);
      expect(screen.isOff(PICK_FIRST)).toBe(true);
    },
  );
});

describe("no business left", () => {
  it("Given a list that loaded with no business, then it says so, not that it couldn't load", async () => {
    fake.only();

    const screen = await openSheet();
    await screen.press(retry);

    expect(screen.words()).toContain("No business takes jobs from you right now.");
    expect(screen.words()).not.toContain(en["addJob.businesses.failed"]);
    expect(fake.workRefetches).toBe(1);
  });
});

describe("the form", () => {
  it("Given the parts, then they are who for, phone, name, address, job type, when, more, in this order; no who gets it, length, source or urgent", async () => {
    const screen = await openSheet();
    await screen.press(BRIGHT);
    const closed = screen.words();

    await screen.press("Add price or email");

    const order = places(closed, [
      BRIGHT,
      PHONE_FIELD,
      "Name",
      "Address",
      t("newJob.jobType"),
      t("newJob.notes"),
      t("newJob.when"),
      "Add price or email",
    ]);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(screen.words()).toEqual(
      expect.arrayContaining([
        t("newJob.price"),
        t("newJob.aptNote"),
        t("newJob.email.label"),
        t("newJob.notes"),
      ]),
    );
    const owners = [t("newJob.source"), t("newJob.urgent"), LENGTH, WHO];
    expect(owners.filter((word) => screen.words().includes(word))).toEqual([]);
  });

  it("Given an empty phone, address or job type, or a time that passed, when the button is pressed, then nothing is sent and each field says why", async () => {
    const screen = await openSheet();
    await screen.press(BRIGHT);

    await screen.press(addButton());
    const empty = screen.words().filter((word) => word === t("newJob.problem.required"));
    await screen.press(t("newJob.when.today"));
    await fake.pickTime(screen, "today", 10, 30);
    vi.setSystemTime("2026-12-24T16:00:00.000Z");
    await screen.press(addButton());

    expect(empty).toHaveLength(3);
    expect(screen.words()).toContain(t("newJob.problem.scheduledPast"));
    expect(fake.calls("addOwnJob")).toEqual([]);
  });

  it("Given a filled form, then the body has the picked business, the phone as E.164, the cents, the time in UTC and the picked place, and no `leadSource`, `urgent` or `durationMinutes`", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.type("Address", "12 Oak");
    await vi.advanceTimersByTimeAsync(400);
    await screen.settle();
    await screen.press("12 Oak St, Austin, TX");
    await screen.press("Add price or email");
    await screen.type(t("newJob.price"), "$185.50");
    await screen.press(t("newJob.when.today"));
    await fake.pickTime(screen, "today", 17, 15);

    await screen.press(addButton());

    const [body] = fake.bodies("addOwnJob");
    expect(body).toMatchObject({
      businessId: B,
      phone: "+15122014410",
      customerName: "Sarah Miller",
      address: "12 Oak St, Austin, TX 78701",
      jobTypeId: LOCKOUT,
      customFields: { door: "Front" },
      quotedPriceCents: 18550,
      scheduledAt: "2026-12-24T22:15:00.000Z",
      placeId: "place-1",
    });
    for (const key of ["leadSource", "urgent", "durationMinutes"]) {
      expect(body).not.toHaveProperty(key);
    }
  });

  it("Given Now, then no `scheduledAt` is sent", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press(t("newJob.when.today"));
    await fake.pickTime(screen, "today", 17, 15);

    await screen.press(t("newJob.when.now"));
    await screen.press(addButton());

    expect(fake.bodies("addOwnJob")).toHaveLength(1);
    expect(fake.bodies("addOwnJob")[0]).not.toHaveProperty("scheduledAt");
  });

  it('Given a full phone number typed, then no customer is looked up, and no name, address, past jobs or "new customer" shows', async () => {
    const screen = await openSheet();
    await screen.press(BRIGHT);

    await screen.type(PHONE_FIELD, PHONE);
    await vi.advanceTimersByTimeAsync(2000);
    await screen.settle();

    expect(fake.calls("lookupCustomer")).toEqual([]);
    expect(screen.value("Name")).toBe("");
    expect(screen.value("Address")).toBe("");
    expect(screen.text()).not.toMatch(/new customer|past job|same as last|sarah/i);
  });

  it("Given the form, then `getBoard`, `getFreeTechs` and `lookupCustomer` are never called", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press(t("newJob.when.scheduled"));
    await fake.pickTime(screen, "scheduled", 17, 15);

    await screen.press(addButton());

    const routes = fake.sent.map((one) => one.route);
    expect(routes).toContain("addOwnJob");
    expect(
      routes.filter((route) => ["getBoard", "getFreeTechs", "lookupCustomer"].includes(route)),
    ).toEqual([]);
  });

  it("Given the address field, then suggestions are asked for the picked business, and none before a pick", async () => {
    const screen = await openSheet();
    await screen.type("Address", "12 Oak");
    await vi.advanceTimersByTimeAsync(1000);
    const before = fake.calls("suggestAddresses").length;

    await screen.press(BRIGHT);
    await screen.type("Address", "12 Oak S");
    await vi.advanceTimersByTimeAsync(1000);

    expect(before).toBe(0);
    expect(fake.bodies("suggestAddresses")).toMatchObject([{ businessId: B, text: "12 Oak S" }]);
  });
});

describe("the draft", () => {
  it("Given a draft, when the sheet closes and opens, then it is back with its pick; a picked business the tech left is not picked any more", async () => {
    const first = await openSheet();
    await fillJob(first);
    await closeSheet(first);

    const second = await openSheet();
    const back = {
      phone: second.value(PHONE_FIELD),
      button: second.words().includes(addButton()),
    };
    await closeSheet(second);
    // Dani left B. Two are still there, so none is named by itself.
    fake.signIn(DANI, { [C]: TECH, [A]: TECH });
    fake.work([
      { id: C, name: COAST, timeZone: "America/Los_Angeles" },
      { id: A, name: AVI, timeZone: "America/Chicago" },
    ]);
    const third = await openSheet();

    expect(back).toEqual({ phone: PHONE, button: true });
    expect(third.value(PHONE_FIELD)).toBe(PHONE);
    expect(third.isOff(PICK_FIRST)).toBe(true);
  });

  it('Given only a pick, then "Draft saved" does not show and nothing is kept', async () => {
    const screen = await openSheet();

    await screen.press(BRIGHT);
    await vi.advanceTimersByTimeAsync(600);
    await screen.settle();
    const words = screen.words();
    await closeSheet(screen);

    expect(words).not.toContain(t("newJob.draftSaved"));
    expect(fake.draft()).toBeNull();
  });

  it.each([
    ["sign out", () => fake.signOut()],
    ["someone else signing in", () => fake.signInAs(MIKE)],
    ["24 hours", async () => void vi.setSystemTime(Date.now() + DRAFT_MAX_AGE_MS + 1)],
    ["a deleted account", () => fake.deleteAccount(DANI)],
  ])(
    "Given sign out, someone else signing in, 24 hours or a deleted account, then the draft is gone from the phone (%s)",
    async (name, leave) => {
      const screen = await openSheet();
      await fillJob(screen);
      await closeSheet(screen);
      const kept = fake.draft();

      await leave();
      await vi.advanceTimersByTimeAsync(5);
      // An old draft goes when the sheet next loads it.
      if (name === "24 hours") await closeSheet(await openSheet());

      expect(kept).toMatchObject({ phone: PHONE, businessId: B });
      expect(fake.draft()).toBeNull();
    },
  );

  it("Given a New job draft saved by an older build, then it still opens", async () => {
    const storage = fake.storage;
    const store = createDraftStore(storage, DANI, B);
    const old = {
      id: "0193b6a0-7c00-7000-8000-0000000000c1",
      phone: "5551234567",
      customerName: "",
      street: "1 Main St",
      aptNote: "",
      jobTypeId: null,
      customFields: {},
      urgent: false,
      price: "",
      leadSource: null,
      notes: "",
    };
    await storage.setItem(store.key, JSON.stringify({ savedAt: Date.now(), draft: old }));

    const draft = await store.load();

    expect(draft).toMatchObject({ ...old, when: "now", who: "all" });
  });
});

describe("permissions", () => {
  it.each([
    [403, "permission_denied"],
    [404, "not_found"],
  ])(
    "Given a tech B turned off, when they add a job for B with an old token, then it says they can't add jobs for B any more, the draft stays, the session and the list are read again and the pick is cleared (%i)",
    async (status, code) => {
      fake.queue("addOwnJob", refused(status, code));
      const screen = await openSheet();
      await fillJob(screen);

      await screen.press(addButton());
      await vi.advanceTimersByTimeAsync(600);

      expect(screen.text()).toContain(`You can't add jobs for ${BRIGHT} any more.`);
      expect(fake.draft()).toMatchObject({ phone: PHONE });
      expect(fake.refreshed).toBe(1);
      expect(fake.workRefetches).toBeGreaterThan(0);
      expect(screen.isOff(PICK_FIRST)).toBe(true);
    },
  );

  it("Given B refused the tech and only C is left, when the sheet is closed and opened, then C is still not named by itself", async () => {
    fake.queue("addOwnJob", refused(403, "permission_denied"));
    const first = await openSheet();
    await fillJob(first);
    fake.only(C);
    await first.press(addButton());
    await closeSheet(first);

    const second = await openSheet();

    expect(second.value(PHONE_FIELD)).toBe(PHONE);
    expect(second.isOff(PICK_FIRST)).toBe(true);
    await second.press(COAST);
    expect(second.words()).toContain(addButton(COAST));
  });

  it("Given a tech, then nothing in the form or the bar says the business knew the customer", async () => {
    const { sentToast } = await import("./sent-toast");
    const screen = await openSheet();
    await fillJob(screen);
    const form = screen.text();

    await screen.press(addButton());

    expect(sentToast.read()?.text).toBe(`Added for ${BRIGHT}`);
    expect(`${form}\n${screen.text()}`).not.toMatch(
      /new customer|past job|same as last|returning|known|knew|last address/i,
    );
    expect(fake.calls("lookupCustomer")).toEqual([]);
  });

  it("Given a log line, then it has no name, phone, address or notes", async () => {
    const logged: unknown[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...line) => void logged.push(...line));
    }
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press("Add price or email");
    await screen.type(t("newJob.notes"), "Dog in the yard");

    fake.queue("addOwnJob", offline, refused(500, "internal", "Something went wrong"));
    await screen.press(addButton());
    await screen.press(addButton());
    // A phone that can't write any more: the failure may be logged, never what was typed.
    fake.storage.setItem = async () => {
      throw new Error("Sarah Miller 12 Oak St +15122014410 Dog in the yard");
    };
    await screen.press(addButton());

    expect(fake.calls("addOwnJob").length).toBeGreaterThan(0);
    expect(logged.map(String).join("\n")).not.toMatch(/sarah|oak st|201-?4410|dog in/i);
  });
});

describe("the pick by itself", () => {
  const bright = { id: B, name: BRIGHT, timeZone: "America/New_York" };
  const coast = { id: C, name: COAST, timeZone: "America/Los_Angeles" };
  const randomBytes = (length: number) => new Uint8Array(length).fill(7);
  const timed = {
    ...withBusiness(emptyDraft(A), bright),
    phone: PHONE,
    when: "scheduled" as const,
    scheduledAt: "2026-12-24T22:15:00.000Z",
    pickedZone: bright.timeZone,
  };

  it("Given a picked time and Undo, when another business is picked, then 5:15 PM is still 5:15 PM there", () => {
    const back = afterUndo(timed, randomBytes);

    const picked = withBusiness(back, coast);

    expect(back).toMatchObject({ businessId: null, scheduledAt: timed.scheduledAt, sent: null });
    expect(picked.scheduledAt).toBe("2026-12-25T01:15:00.000Z");
  });

  it("Given the tech's business just refused them, when one other is left, then it is not named by itself", () => {
    const unpicked = withBusiness(timed, null);

    const opened = settledPick(unpicked, [coast]);
    const refusedNow = settledPick(afterRefusal(timed), [coast]);

    expect(opened.businessId).toBe(C);
    expect(refusedNow.businessId).toBeNull();
    expect(withBusiness(refusedNow, coast)).toMatchObject({ businessId: C, refused: false });
  });
});

// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B750)
describe("a job type's questions", () => {
  it('Given an optional question, then its label says "(optional)"; given a required one, then it does not', async () => {
    const screen = await openSheet();
    await screen.press(BRIGHT);

    await screen.press("Lockout");

    const labels = ["Door", "Door (optional)", "Floors", "Floors (optional)"];
    expect(labels.filter((label) => screen.words().includes(label))).toEqual([
      "Door",
      "Floors (optional)",
    ]);
  });
});

describe("new job stays", () => {
  it("Given an owner, then New job has its rows in order and the same request body as before", async () => {
    fake.signIn(DANI, { [A]: OWNS });
    fake.queue("getBoard", { ok: true, value: { timeZone: "America/Chicago", techs: [] } });
    fake.queue("createJob", { ok: true, value: { job: { id: "x" }, customer: null } });
    fake.queue("lookupCustomer", { ok: true, value: { customer: null } });
    fake.queue("createOffers", { ok: true, value: { job: { id: "x" }, offers: [] } });
    const { NewJobScreen } = await import("./screens/NewJobScreen");
    const screen = mount(() => jsx(NewJobScreen, {}), tick);
    await screen.settle();
    await screen.type(PHONE_FIELD, PHONE);
    await screen.type("Address", "12 Oak St");
    await screen.press("Lockout");
    await screen.type("Door", "Front");
    const closed = screen.words();
    await screen.press(en["newJob.more.add"]);
    const opened = screen.words();

    const main = screen
      .nodes()
      .filter((node) => node.type === "Button" || node.type === "LegacyButton")
      .at(-1);
    const create = main?.props.onPress as () => void;
    create();
    await screen.settle();

    const order = places(closed, [
      PHONE_FIELD,
      "Name",
      "Address",
      t("newJob.jobType"),
      t("newJob.when"),
      t("newJob.price"),
      t("newJob.note"),
      en["newJob.more.add"],
    ]);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const more = places(opened, [
      t("newJob.aptNote"),
      t("newJob.email.label"),
      t("newJob.source"),
      t("newJob.urgent"),
    ]);
    expect(more).not.toContain(-1);
    expect(more).toEqual([...more].sort((a, b) => a - b));
    expect(opened).toContain(t("newJob.title"));
    expect(fake.bodies("createJob")).toEqual([
      {
        id: expect.any(String),
        businessId: A,
        phone: "+15122014410",
        address: "12 Oak St",
        jobTypeId: LOCKOUT,
        urgent: false,
        customFields: { door: "Front" },
        durationMinutes: 45,
        allowOpenJob: false,
      },
    ]);
  });
});
