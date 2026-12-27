// Spec: agent-os/specs/2026-12-23-1932-calendar-empty-slot (B536): New job opened from a calendar slot,
// on the real shell. Which slot a press gives: calendar/calendar-slot.dom.test.tsx.
// Now is 9:00 AM, Friday Dec 18 2026, Chicago. Markup assumed: see test/new-job.fake.ts, and a slot is
// `[data-slot]` with `data-start-minute` in its `[data-column]`.
import type { Calendar } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board } from "../../../test/board.fake";
import {
  A,
  api,
  asked,
  B,
  bodyOf,
  clean,
  client,
  DANI,
  draftKey,
  failed,
  field,
  fillJob,
  freeAt,
  keepDraft,
  ME,
  MIKE,
  mainButton,
  maria,
  OFF,
  OWNER,
  ok,
  oldDraft,
  openNewJob,
  panel,
  pick,
  picked,
  press,
  pressButton,
  pressMain,
  render,
  settle,
  setUp,
  shownIn,
  tearDown,
  tech,
  type,
  writes,
} from "../../../test/new-job.fake";
import { CalendarPage } from "../calendar";
import { type NewJobCustomer, type NewJobSlot, useOpenNewJob } from "../ui";
import { loadNewJob } from "./index";

/** What the signed in person may do, for the calendar page; the shell gets the same. */
const signedIn = vi.hoisted(() => ({ businesses: {} as Record<string, readonly string[]> }));
vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => ({
  ...(await import("../../../test/new-job-api.fake")).authModule,
  useBusinesses: () => signedIn.businesses,
}));

beforeAll(loadNewJob);
beforeEach(setUp);
afterEach(() => {
  tearDown();
  vi.unstubAllEnvs();
});

/** Mike's, Saturday Dec 19 at 6:00 PM in Chicago: already the 20th in UTC. */
const mikes: NewJobSlot = {
  businessId: A,
  scheduledAt: "2026-12-20T00:00:00.000Z",
  techId: MIKE,
};
const sarah: NewJobCustomer = {
  businessId: A,
  phone: "+17185550142",
  name: "Sarah Miller",
  address: "12 Oak St, Austin, TX 78701",
};

/** A page that opens New job as the calendar and the customer's panel do. */
function Opener({ slot }: { slot: NewJobSlot }) {
  const openNew = useOpenNewJob();
  return (
    <>
      <button type="button" data-from-slot onClick={() => openNew?.(undefined, slot)}>
        Slot
      </button>
      <button type="button" data-for-customer onClick={() => openNew?.(sarah)}>
        Customer
      </button>
    </>
  );
}
const pressSlot = () => press(document.querySelector<HTMLElement>("[data-from-slot]"));
async function openFrom(
  slot: NewJobSlot,
  businesses: Record<string, readonly string[]> = { [A]: OWNER },
) {
  await render(businesses, <Opener slot={slot} />);
  await pressSlot();
}
const without = (action: string) => OWNER.filter((one) => one !== action);
const whenShown = () => [...picked("when"), shownIn("day"), shownIn("time")];
const AT_SIX = ["Pick a day", "2026-12-19", "18:00"];
const whoShown = () => picked("who");
const busyDialog = () => document.querySelector('[role="alertdialog"]');

describe("New job from a slot", () => {
  it("Given New job opened from Mike's slot, when it shows, then When is Pick a day with that day and time in the business's time zone, Who gets it is Mike, and the button says \"Assign to Mike\"", async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");

    await openFrom(mikes);

    expect(whenShown()).toEqual(AT_SIX);
    expect(whoShown()).toEqual(["Mike Tan"]);
    await fillJob();
    expect(clean(mainButton())).toBe("Assign to Mike");
  });

  it("Given it is sent, when Create job succeeds, then `assignJob` goes for that job with Mike's id, the slot's business and `allowOverlap` false", async () => {
    await openFrom(mikes);
    await fillJob();

    await pressMain();

    expect(writes()).toEqual(["createJob", "assignJob"]);
    expect(bodyOf("createJob")).toMatchObject({
      businessId: A,
      scheduledAt: mikes.scheduledAt,
    });
    expect(asked("assignJob")[0]?.input).toEqual({
      params: { jobId: bodyOf("createJob")?.id },
      body: { businessId: A, techId: MIKE, allowOverlap: false },
    });
    expect(panel()).toBeNull();
  });

  it("Given the caller's own column, when New job opens, then Me is picked; without `job.accept` Everyone free is", async () => {
    await openFrom({ ...mikes, techId: ME });
    const own = [whenShown(), whoShown()];
    await pressButton("Cancel");

    await openFrom({ ...mikes, techId: ME }, { [A]: without("job.accept") });

    expect(own).toEqual([AT_SIX, ["I'll do it"]]);
    expect(whenShown()).toEqual(AT_SIX);
    expect(whoShown()).toEqual(["Everyone free"]);
  });

  it("Given a saved draft with a phone, address, time and tech, when New job opens from a slot, then the slot's time and tech replace the draft's, and the id, phone and address stay", async () => {
    keepDraft({
      when: "today",
      scheduledAt: "2026-12-18T20:00:00.000Z",
      who: "one",
      techId: DANI,
    });

    await openFrom(mikes);
    const shown = [whenShown(), whoShown(), shownIn("phone"), shownIn("address")];
    await pressMain();

    expect(shown).toEqual([AT_SIX, ["Mike Tan"], oldDraft().phone, oldDraft().address]);
    expect(bodyOf("createJob")).toMatchObject({
      id: oldDraft().id,
      scheduledAt: mikes.scheduledAt,
    });
    expect(bodyOf("assignJob")?.techId).toBe(MIKE);
  });

  it.each([
    ["a tech", { who: "one", techId: DANI }, "Everyone free", "Send to free techs"],
    ["Me", { who: "me", techId: null }, "Everyone free", "Send to free techs"],
    ["Decide later", { who: "none", techId: null }, "Decide later", "Create job"],
  ])(
    "Given a saved draft with %s, when New job opens from a Needs a tech slot, then no tech is kept: Everyone free is picked, and Decide later stays",
    async (_, kept, choice, label) => {
      keepDraft(kept);

      await openFrom({ ...mikes, techId: null });
      const shown = [whenShown(), whoShown()];

      expect(shown).toEqual([AT_SIX, [choice]]);
      expect(clean(mainButton())).toBe(label);
    },
  );

  it("Given a saved draft, when New job opens from a slot and is closed with nothing changed, then the saved draft is as it was", async () => {
    keepDraft({ who: "one", techId: DANI });
    const before = sessionStorage.getItem(draftKey());

    await openFrom(mikes);
    const shown = whenShown();
    await pressButton("Cancel");

    expect(shown).toEqual(AT_SIX);
    expect(panel()).toBeNull();
    expect(sessionStorage.getItem(draftKey())).toBe(before);
  });

  it("Given a saved draft with a known customer's phone, when New job opens from a slot and the lookup fills in the name, then closing leaves the saved draft as it was; after a change it is saved with the slot and the name", async () => {
    keepDraft({ who: "one", techId: DANI });
    api.answers.lookupCustomer = () => ok({ customer: maria });
    const before = sessionStorage.getItem(draftKey());

    await openFrom(mikes);
    const filled = [shownIn("customerName"), whenShown()];
    await pressButton("Cancel");
    const afterClose = sessionStorage.getItem(draftKey());
    await pressSlot();
    await type("address", "9 Elm St");

    expect(filled).toEqual([maria.name, AT_SIX]);
    expect(afterClose).toBe(before);
    expect(JSON.parse(sessionStorage.getItem(draftKey()) ?? "null")).toMatchObject({
      customerName: maria.name,
      address: "9 Elm St",
      scheduledAt: mikes.scheduledAt,
      techId: MIKE,
    });
  });

  it("Given New job was opened from a slot and closed, when the toolbar's New job is pressed, then no slot is filled in", async () => {
    await openFrom(mikes);
    const fromSlot = whenShown();
    await pressButton("Cancel");

    await openNewJob();

    expect(fromSlot).toEqual(AT_SIX);
    expect(picked("when")).toEqual(["Now"]);
    expect(whoShown()[0]).toBe("Everyone free");
  });

  it("Given a time or tech changed after the opening, when the calendar is read again, then the change stays", async () => {
    await openFrom(mikes);
    await type("time", "19:30");
    await pick("who", "Mike Tan");
    await pick("who", "Dani Reyes");

    await act(async () => client.invalidateQueries());
    await render({ [A]: OWNER }, <Opener slot={{ ...mikes }} />);

    expect(whenShown()).toEqual(["Pick a day", "2026-12-19", "19:30"]);
    expect(whoShown()).toEqual(["Dani Reyes"]);
  });

  it("Given the slot's tech is not in the board's answer, when it lands, then they are not picked", async () => {
    let land: () => void = () => undefined;
    api.answers.getBoard = () =>
      new Promise((resolve) => {
        land = () => resolve(ok(board({ techs: [tech(DANI, "Dani Reyes")] })));
      });
    await openFrom({ ...mikes, techId: OFF });

    land();
    await settle();

    expect(whenShown()).toEqual(AT_SIX);
    // The only tech left.
    expect(whoShown()).toEqual(["Dani Reyes"]);
  });

  // B499. Spec: agent-os/specs/2026-12-23-2115-who-is-free-later
  it("Given New job opened from Mike's calendar slot, when a job type is picked, then his line says whether he is free then", async () => {
    api.answers.listTechsFreeAt = () => freeAt({ techId: DANI }, { techId: MIKE, isFree: false });
    await openFrom(mikes);
    await settle(50);
    const before = [picked("who"), asked("listTechsFreeAt").length];

    await pick("jobTypeId", "Drain cleaning");
    await settle(50);

    expect(before).toEqual([["Mike Tan"], 0]);
    expect(clean(field("who"))).toContain("Mike is busy then");
    expect(asked("listTechsFreeAt").map((one) => one.input.query)).toEqual([
      { businessId: A, start: mikes.scheduledAt, minutes: 60 },
    ]);
    expect(picked("who")).toEqual(["Mike Tan"]);
  });

  it("Given Mike is busy at the slot after all, when assign answers 409 `tech_busy`, then the Tech busy dialog shows", async () => {
    api.answers.assignJob = () => failed("tech_busy", [{ path: "busyJobIds", message: B }]);
    await openFrom(mikes);
    await fillJob();

    await pressMain();

    expect(bodyOf("assignJob")).toMatchObject({ techId: MIKE, allowOverlap: false });
    expect(clean(busyDialog())).toContain("Mike Tan is busy then");
  });

  it("Given New job opened for a customer, when it shows, then it is filled in as before this change, with nothing of an earlier slot", async () => {
    await openFrom(mikes);
    const fromSlot = whenShown();
    await pressButton("Cancel");

    await press(document.querySelector<HTMLElement>("[data-for-customer]"));

    expect(fromSlot).toEqual(AT_SIX);
    expect(shownIn("phone")?.replace(/\D/g, "")).toContain("7185550142");
    expect(shownIn("customerName")).toBe(sarah.name);
    expect(shownIn("address")).toBe(sarah.address);
    expect(picked("when")).toEqual(["Now"]);
    expect(whoShown()[0]).toBe("Everyone free");
  });
});

describe("New job from a slot (Permissions)", () => {
  it("Given businesses A and B, when a slot of B's calendar is pressed, then New job works in B; given no `job.create` in B, then it opens plain with no slot filled in", async () => {
    const inB = { ...mikes, businessId: B };
    await openFrom(inB, { [A]: OWNER, [B]: OWNER });
    const shown = whenShown();
    await fillJob();
    await pressMain();

    await openFrom(inB, { [A]: OWNER, [B]: ["job.view_all"] });

    expect(shown).toEqual(AT_SIX);
    expect(bodyOf("createJob")).toMatchObject({ businessId: B });
    expect(bodyOf("assignJob")).toMatchObject({ businessId: B, techId: MIKE });
    expect(panel()).not.toBeNull();
    expect(picked("when")).toEqual(["Now"]);
    expect(whoShown()[0]).toBe("Everyone free");
  });
});

describe("New job from the calendar page", () => {
  /** Today with one job of Dani's, so the day has a grid. */
  const today: Calendar = {
    timeZone: "America/Chicago",
    from: "2026-12-18",
    days: 1,
    techs: [
      { id: DANI, name: "Dani Reyes" },
      { id: MIKE, name: "Mike Tan" },
    ],
    jobs: [
      {
        id: "0193b6a0-7c00-7000-8000-0000000000f2",
        status: "accepted",
        urgent: false,
        techId: DANI,
        jobType: { name: "Rekey", icon: "key" },
        address: "5 Hill Dr",
        start: "2026-12-18T17:00:00.000Z",
        minutes: 60,
        quotedPriceCents: null,
        offeredTo: 0,
        customerName: null,
        lateSince: null,
        techPhone: null,
      },
    ],
  };
  async function openPage(actions: readonly string[]) {
    api.answers.getCalendar = () => ok(today);
    signedIn.businesses = { [A]: actions };
    await render(signedIn.businesses, <CalendarPage />);
  }
  /** Mike's 6:00 PM, pressed as a mouse does: the focus goes to what can hold it around the press. */
  async function pressMikes() {
    const slot = document.querySelector<HTMLElement>(
      '[data-column="Mike Tan"] [data-slot][data-start-minute="1080"]',
    );
    act(() => {
      const goesOn = slot?.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
      );
      if (goesOn) slot?.closest<HTMLElement>("[tabindex]")?.focus();
    });
    await press(slot);
  }

  it("Given New job opened from a slot, when it is closed, then the focus is on that slot's column", async () => {
    await openPage(OWNER);
    await pressMikes();
    // The panel takes the focus a moment after it opens: later than one tick on a busy machine.
    await vi.waitFor(() => expect(panel()?.contains(document.activeElement)).toBe(true));

    await pressButton("Cancel");

    expect(panel()).toBeNull();
    const focused = document.activeElement;
    expect(focused?.closest("[data-column]")?.getAttribute("data-column")).toBe("Mike Tan");
  });

  it("Given a person with `job.create` and no `job.assign`, when Mike's slot is pressed, then New job gets only the time, shows no Who gets it and sends no assign", async () => {
    await openPage(without("job.assign"));
    await pressMikes();
    const shown = [whenShown(), field("who")];
    await fillJob();

    await pressMain();

    expect(shown).toEqual([["Pick a day", "2026-12-18", "18:00"], null]);
    expect(writes()).toEqual(["createJob"]);
    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: "2026-12-19T00:00:00.000Z" });
  });
});
