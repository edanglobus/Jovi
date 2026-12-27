// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short (When, Who gets it, Sending and drafts, the
// opener, Permissions), and who is free at a later time: 2026-12-23-2115-who-is-free-later (B499).
// Markup assumed: see test/new-job.fake.ts.
import type { BusinessActions } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../test/board.fake";
import {
  A,
  AC,
  api,
  asked,
  auth,
  B,
  BUSY,
  bodyOf,
  button,
  buttonIn,
  choice,
  choices,
  chooseLength,
  clean,
  client,
  DANI,
  draftKey,
  errorOf,
  failed,
  field,
  fields,
  fillJob,
  freeAt,
  input,
  keepDraft,
  ME,
  MIKE,
  mainButton,
  never,
  OFF,
  OWNER,
  ok,
  oldDraft,
  open,
  openMore,
  openNewJob,
  panel,
  pick,
  picked,
  press,
  pressButton,
  pressMain,
  reload,
  render,
  settle,
  setUp,
  shownIn,
  tearDown,
  tech,
  text,
  theJob,
  toolbarButton,
  type,
  typeNamed,
  writes,
} from "../../../test/new-job.fake";
import { type NewJobCustomer, useOpenNewJob } from "../ui";
import { clearDrafts } from "./clear-drafts";

import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

// The form is a file of its own; the shell has asked for it by the time a person presses.
beforeAll(loadNewJob);
beforeEach(setUp);
afterEach(() => {
  tearDown();
  vi.unstubAllEnvs();
});

const onJob = { job: boardJob(), start: "2026-12-18T14:00:00.000Z" };
/** Mike free, Dani free until 5:15 PM; the caller, a tech on a job and one not taking offers. */
const everyone = () => {
  api.answers.getBoard = () =>
    ok(
      board({
        techs: [
          tech(DANI, "Dani Reyes", { freeUntil: "2026-12-18T23:15:00.000Z" }),
          tech(MIKE, "Mike Tan"),
          tech(ME, "Olga Owner"),
          tech(BUSY, "Bo Busy", { now: onJob }),
          tech(OFF, "Fay Off", { available: false }),
        ],
      }),
    );
};
const nobodyFree = () => {
  api.answers.getBoard = () => ok(board({ techs: [tech(BUSY, "Bo Busy", { now: onJob })] }));
};
const who = () => clean(field("who"));
const ids = (index = 0) => [...((bodyOf("sendOffers", index)?.techIds as string[]) ?? [])].sort();
async function later() {
  await pick("when", "Later today");
  await type("time", "14:00");
}
async function pressEscape() {
  await act(async () => {
    panel()?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
  });
  await settle();
}
const invalidDraftKeys = () =>
  Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i) ?? "").filter(
    (key) => key.startsWith("jovi.newJob."),
  );

describe("When", () => {
  it("Given Now, then no `scheduledAt` is sent, even after a time was picked", async () => {
    await open();
    await fillJob();
    await later();

    await pick("when", "Now");
    await pressMain();

    expect(bodyOf("createJob")).toBeDefined();
    expect(bodyOf("createJob")).not.toHaveProperty("scheduledAt");
  });

  it("Given Later today and 2:00 PM for a Chicago business in a browser in New York, then `scheduledAt` is 2:00 PM of the business's today in UTC", async () => {
    vi.stubEnv("TZ", "America/New_York");
    await open();
    await fillJob();

    await later();
    await pressMain();

    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: "2026-12-18T20:00:00.000Z" });
  });

  it("Given Pick a day, then a day and a time are sent as UTC of the business's zone", async () => {
    await open();
    await fillJob();

    await pick("when", "Pick a day");
    await type("day", "2026-12-19");
    await type("time", "14:00");
    await pressMain();

    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: "2026-12-19T20:00:00.000Z" });
  });

  // Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (B625)
  it("Given Pick a day, then Day and Time say what to pick; when the job is sent without them, then each says it again as its problem, which goes once it is picked", async () => {
    await open();
    await fillJob();
    await pick("when", "Pick a day");
    const shown = [input("day")?.textContent, clean(field("when"))];
    const problems = () =>
      [...(field("when")?.querySelectorAll("[data-error]") ?? [])].map((one) => clean(one));

    await pressMain();
    const both = problems();
    await type("day", "2026-12-19");
    const half = problems();
    await pressMain();
    const still = asked("createJob").length;
    await type("time", "14:00");
    const none = problems();
    await pressMain();

    expect(shown[0]).toBe("Pick a day");
    expect(shown[1]).toContain("Pick a time");
    expect(both).toEqual(["Pick a day", "Pick a time"]);
    expect(half).toEqual(["Pick a time"]);
    expect([still, none]).toEqual([0, []]);
    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: "2026-12-19T20:00:00.000Z" });
  });

  it('Given a time that has passed, or a Later today draft from yesterday, then "Pick a time later than now" shows and nothing is sent', async () => {
    await open();
    await fillJob();
    await pick("when", "Later today");
    await type("time", "09:15");
    vi.setSystemTime(new Date("2026-12-18T15:30:00Z"));
    await pressMain();
    const past = errorOf("scheduledAt");
    await pressButton("Cancel");
    keepDraft({ when: "today", scheduledAt: "2026-12-17T20:00:00.000Z", techId: null });

    await openNewJob();
    await pressMain();

    expect(past).toBe("Pick a time later than now");
    expect(errorOf("scheduledAt")).toBe("Pick a time later than now");
    expect(asked("createJob")).toHaveLength(0);
  });

  it.each([
    ["loading", never, "Getting the business time zone"],
    ["failed", () => failed("service_unavailable"), "Couldn't get the business time zone"],
  ])(
    "Given the time zone is loading or failed, then the time can't be typed, the note says so, and Now still works (%s)",
    async (_, answer, note) => {
      api.answers.getCalendar = answer;
      await open();
      await fillJob();
      await pick("when", "Later today");
      const locked = input("time")?.disabled;
      const said = text();

      await pick("when", "Now");
      await pressMain();

      expect(locked).toBe(true);
      expect(said).toContain(note);
      expect(asked("createJob")).toHaveLength(1);
    },
  );
});

describe("Who gets it", () => {
  it("Given `job.assign` and Now, then Everyone free is picked and names the free ones, over each tech with their word, without the caller", async () => {
    everyone();

    await open();

    expect(picked("who")).toEqual(["Everyone free"]);
    expect(who()).toContain("Mike Tan");
    expect(who()).toContain("Dani Reyes");
    expect(who()).toContain("Free until 5:15 PM");
    expect(who()).toContain("Everyone free Dani and Mike");
    expect(who()).toMatch(/Mike Tan ?Free/);
    expect(who()).toMatch(/Bo Busy ?On a job now/);
    expect(who()).toMatch(/Fay Off ?Not taking offers/);
    expect(who()).not.toContain("Olga Owner");
  });

  it("Given Now and 2 free techs on screen, then one `sendOffers` goes with exactly those 2 ids and `only: taking_offers`", async () => {
    everyone();
    await open();
    await fillJob();

    await pressButton("Send to 2 free techs");

    expect(writes()).toEqual(["createJob", "sendOffers"]);
    expect(ids()).toEqual([MIKE, DANI].sort());
    expect(bodyOf("sendOffers")?.only).toBe("taking_offers");
  });

  it("Given 409 `no_techs`, then the footer says the job was created but no tech can take it, with Done", async () => {
    api.answers.sendOffers = () => failed("no_techs");
    await open();
    await fillJob();
    await later();

    await pressMain();

    expect(text()).toContain("The job was created, but no tech is available to take it now.");
    expect(button("Done")).toBeDefined();
    expect(writes()).toEqual(["createJob", "sendOffers"]);
  });

  it("Given Now and no one free, then nobody is picked, the button asks who gets it, and only Decide later sends `createJob`", async () => {
    nobodyFree();
    await open();
    await fillJob();
    const line = who();
    const label = clean(mainButton());

    await pressMain();

    const early = writes();
    await pick("who", "Decide later");
    await pressButton("Create job");

    expect(line).toMatch(/Bo Busy ?On a job now/);
    expect([label, early]).toEqual(["Next: who gets it?", []]);
    expect(writes()).toEqual(["createJob"]);
  });

  it("Given one tech is pressed, then Assign to Mike sends `assignJob` for Mike", async () => {
    await open();
    await fillJob();

    await pick("who", "Mike Tan");
    const label = clean(mainButton());
    await pressMain();

    expect(label).toBe("Assign to Mike");
    expect(writes()).toEqual(["createJob", "assignJob"]);
    expect(bodyOf("assignJob")).toMatchObject({ businessId: A, techId: MIKE });
  });

  // B859. Spec: agent-os/specs/2026-12-27-1120-new-job-any-order
  it("Given two techs are pressed, then the offer goes to exactly those; both pressed again, then Everyone free", async () => {
    everyone();
    await open();
    await fillJob();
    await pick("who", "Mike Tan");
    await pick("who", "Bo Busy");
    const two = [picked("who"), clean(mainButton())];
    await pick("who", "Mike Tan");
    await pick("who", "Bo Busy");
    const none = picked("who");
    await pick("who", "Bo Busy");
    await pick("who", "Dani Reyes");

    await pressButton("Send to Bo and Dani");

    expect(two).toEqual([["Mike Tan", "Bo Busy"], "Send to Mike and Bo"]);
    expect(none).toEqual(["Everyone free"]);
    expect(bodyOf("sendOffers")).toEqual({ businessId: A, techIds: [BUSY, DANI] });
  });

  it("Given a tech who takes no offers, when pressed, then they are alone; when another is pressed after, then they go", async () => {
    everyone();
    await open();
    await pick("who", "Mike Tan");

    await pick("who", "Fay Off");
    const alone = picked("who");
    await pick("who", "Dani Reyes");

    expect(alone).toEqual(["Fay Off"]);
    expect(picked("who")).toEqual(["Dani Reyes"]);
  });

  it.each(["one", "few"])(
    "Given a kept pick of techs (%s) and no board, then the button asks who gets it and nothing is sent",
    async (choiceName) => {
      api.answers.getBoard = () => failed("service_unavailable");
      keepDraft({ who: choiceName, techId: MIKE, techIds: [MIKE, DANI] });
      await open();

      const label = clean(mainButton());
      await pressMain();

      expect(label).toBe("Next: who gets it?");
      expect(writes()).toEqual([]);
    },
  );

  it("Given one tech who is free, then they are picked from the start; given no tech but the caller, then the caller is", async () => {
    api.answers.getBoard = () => ok(board({ techs: [tech(MIKE, "Mike Tan"), tech(ME, "Olga")] }));
    await open();
    const only = picked("who");
    await pressButton("Cancel");
    client.clear();
    api.answers.getBoard = () => ok(board({ techs: [tech(ME, "Olga Owner")] }));

    await openNewJob();

    expect(only).toEqual(["Mike Tan"]);
    expect(picked("who")).toEqual(["I'll do it"]);
    expect(who()).toContain("No techs yet");
  });

  it("Given 25 techs, then 3 show, and the list behind them finds one by name and keeps the pick on the card", async () => {
    const id = (n: number) => `0193b6a0-7c00-7000-8000-0000000003${String(n).padStart(2, "0")}`;
    api.answers.getBoard = () =>
      ok(
        board({
          techs: Array.from({ length: 25 }, (_, n) =>
            tech(id(n), `Tech ${String.fromCharCode(65 + n)}`),
          ),
        }),
      );
    await open();
    await fillJob();
    const boxes = () => choices("who").filter((one) => one.getAttribute("role") === "checkbox");
    const onCard = boxes().length;

    await press(buttonIn(field("who"), "All 25 techs"));
    const inList = boxes().length;
    const search = field("who")?.querySelector<HTMLInputElement>('input[type="search"]');
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      set?.call(search, "tech y");
      search?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    const found = boxes().length;
    await pick("who", "Tech Y");
    await press(buttonIn(field("who"), "Show fewer"));

    // Everyone free is one more.
    expect([onCard, inList, found]).toEqual([4, 26, 2]);
    expect(picked("who")).toEqual(["Tech Y"]);
    expect(clean(mainButton())).toBe("Assign to Tech Y.");
  });

  it("Given Me, then `assignJob` gets the caller's id; given Decide later, then only `createJob` is sent", async () => {
    await open();
    await fillJob();
    await pick("who", "I'll do it");
    await pressMain();
    await openNewJob();
    await fillJob();

    await pick("who", "Decide later");
    await pressMain();

    expect(bodyOf("assignJob")).toMatchObject({ techId: ME });
    expect(writes()).toEqual(["createJob", "assignJob", "createJob"]);
  });

  it("Given `tech_busy`, then the dialog asks; Assign anyway sends `allowOverlap`, and Decide later closes the form and leaves the job with no tech", async () => {
    api.answers.assignJob = (input) =>
      input.body?.allowOverlap === true
        ? ok({ job: theJob, techNotified: true })
        : failed("tech_busy", [{ path: "busyJobIds", message: B }]);
    const dialogButton = (name: string) =>
      buttonIn(
        [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')]
          .filter((one) => one !== panel())
          .at(-1) ?? null,
        name,
      );
    const assignMike = async () => {
      await openNewJob();
      await fillJob();
      await pick("who", "Mike Tan");
      await pressMain();
    };
    await render();
    await assignMike();
    await press(dialogButton("Assign anyway"));
    const afterAnyway = panel();
    await assignMike();

    await press(dialogButton("Decide later"));

    expect(bodyOf("assignJob", 1)).toMatchObject({ techId: MIKE, allowOverlap: true });
    expect(afterAnyway).toBeNull();
    expect(panel()).toBeNull();
    expect(asked("assignJob")).toHaveLength(3);
    expect(asked("createJob")).toHaveLength(2);
  });

  it("Given the board fails, then One tech says so with Try again, and Everyone free sends the offer with no `techIds`, so the API picks who takes offers", async () => {
    api.answers.getBoard = () => failed("service_unavailable");
    await open();
    await fillJob();
    const broken = [who(), buttonIn(field("who"), "Try again")] as const;

    await pick("who", "Everyone free");
    await pressButton("Send to free techs");

    expect(broken[1]).toBeDefined();
    expect(broken[0]).toContain("couldn't load");
    expect(asked("getFreeTechs")).toHaveLength(0);
    expect(bodyOf("sendOffers")).toEqual({ businessId: A });
    expect(panel()).toBeNull();
  });

  it.each([
    ["Now", false],
    ["a later time", true],
  ])(
    "Given the board is still loading, when Everyone free is sent, then the offer goes with no `techIds` (%s)",
    async (_, isLater) => {
      api.answers.getBoard = never;
      await open();
      await fillJob();
      if (isLater) await later();

      await pressButton("Send to free techs");

      expect(asked("getFreeTechs")).toHaveLength(0);
      expect(bodyOf("sendOffers")).toEqual({ businessId: A });
      expect(panel()).toBeNull();
    },
  );

  it("Given the job was made and the next step got no answer, when Try again is pressed, then only that step is sent, never a second `createJob`", async () => {
    let first = true;
    const sent = api.answers.assignJob;
    api.answers.assignJob = (input) => {
      if (!first) return sent?.(input) as never;
      first = false;
      return failed("service_unavailable");
    };
    await open();
    await fillJob();
    await pick("who", "I'll do it");
    await pressMain();

    await pressButton("Try again");

    expect(writes()).toEqual(["createJob", "assignJob", "assignJob"]);
    expect(panel()).toBeNull();
  });

  it("Given a 400 on the offer, then its words show, the board is not read again and nothing is sent twice", async () => {
    api.answers.sendOffers = () =>
      failed(
        "validation_failed",
        [{ path: "techIds.0", message: "Not available" }],
        "Mike is unavailable",
      );
    await open();
    await fillJob();
    const boardReads = asked("getBoard").length;
    api.answers.getBoard = () =>
      ok(
        board({ techs: [tech(DANI, "Dani Reyes", { available: false }), tech(MIKE, "Mike Tan")] }),
      );

    await pressButton("Send to 2 free techs");

    expect(text()).toContain("The job was created, but it wasn't sent.");
    expect(text()).toContain("Mike is unavailable");
    expect(document.activeElement).toBe(button("Done"));
    expect(asked("getBoard")).toHaveLength(boardReads);
    expect(writes()).toEqual(["createJob", "sendOffers"]);
  });
});

describe("Sending and drafts", () => {
  it('Given phone, address or job type is empty, when the main button is pressed, then nothing is sent and each shows "Required"', async () => {
    await open();
    const label = clean(mainButton());

    await pressMain();

    expect(label).toBe("Next: who is it?");
    expect(writes()).toEqual([]);
    for (const path of ["phone", "address", "jobTypeId"]) expect(errorOf(path)).toBe("Required");
  });

  it("Given two quick presses, then `createJob` is sent once", async () => {
    api.answers.createJob = never;
    await open();
    await fillJob();
    const main = mainButton();
    const label = clean(main);

    act(() => {
      main?.click();
      main?.click();
    });
    await settle();

    expect(label).toBe("Send to 2 free techs");
    expect(asked("createJob")).toHaveLength(1);
  });

  it.each(["Close", "Escape", "Cancel"])(
    "Given a send is on its way, when X, Escape or Cancel is pressed, then the form stays open until the answer (%s)",
    async (way) => {
      let answer: (made: Awaited<ReturnType<typeof never>>) => void = () => undefined;
      api.answers.createJob = () =>
        new Promise((resolve) => {
          answer = resolve;
        });
      await open();
      await fillJob();
      await pressMain();

      if (way === "Escape") await pressEscape();
      else await pressButton(way);
      const during = panel();
      await act(async () => answer(failed("service_unavailable")));
      await settle();

      expect(during).not.toBeNull();
      expect(shownIn("phone")).toBe("718-555-0142");
      if (way === "Escape") await pressEscape();
      else await pressButton(way);
      expect(panel()).toBeNull();
    },
  );

  it("Given a job was made and Try again is on its way, when Done or Escape is pressed, then the form stays open until the answer", async () => {
    api.answers.assignJob = () => failed("service_unavailable");
    await open();
    await fillJob();
    await pick("who", "I'll do it");
    await pressMain();
    api.answers.assignJob = never;
    await pressButton("Try again");

    await pressButton("Done");
    await pressEscape();

    expect(panel()).not.toBeNull();
  });

  it("Given an open job for that customer, then the warning shows and Create anyway sends the same job id with `allowOpenJob`, then the same Who gets it step; another phone takes the warning away", async () => {
    const made = api.answers.createJob;
    api.answers.createJob = (input) =>
      input.body?.allowOpenJob === true ? (made?.(input) as never) : failed("open_job_exists");
    await open();
    await fillJob();
    await pick("who", "I'll do it");
    await pressMain();
    const warned = text();
    await type("phone", "718-555-0199");
    const cleared = text();
    await pressMain();

    await pressButton("Create anyway");

    expect(warned).toContain("already has an open job");
    expect(cleared).not.toContain("already has an open job");
    expect(bodyOf("createJob", 2)).toMatchObject({
      id: bodyOf("createJob", 0)?.id,
      allowOpenJob: true,
    });
    expect(writes().slice(-2)).toEqual(["createJob", "assignJob"]);
  });

  it("Given no connection, then everything typed is still there and the same job id is sent on the next try", async () => {
    api.answers.createJob = () => failed("service_unavailable");
    await open();
    await fillJob();
    await openMore();
    await type("notes", "Dog in the yard");

    await pressMain();
    await pressMain();

    expect(shownIn("phone")).toBe("718-555-0142");
    expect(shownIn("notes")).toBe("Dog in the yard");
    expect(bodyOf("createJob", 1)?.id).toBe(bodyOf("createJob", 0)?.id);
    expect(asked("createJob")).toHaveLength(2);
  });

  it("Given the job is made, then the draft is gone, the lists are read again and the panel closes", async () => {
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await open();
    await fillJob();

    await pressButton("Send to 2 free techs");

    expect(panel()).toBeNull();
    expect(invalidDraftKeys()).toEqual([]);
    // The calendar's reads are under "jobs" (B504).
    for (const key of ["dashboard", "jobs"]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: [key] });
    }
  });

  it.each(["Close", "Escape", "Done"])(
    "Given the job was made but its next step failed, when X, Escape or Done is pressed, then the next New job starts empty (%s)",
    async (way) => {
      api.answers.assignJob = () => failed("job_not_open");
      await open();
      await fillJob();
      await pick("who", "I'll do it");
      await pressMain();

      if (way === "Escape") await pressEscape();
      else await pressButton(way);
      await openNewJob();

      expect(shownIn("phone")).toBe("");
      expect(shownIn("address")).toBe("");
    },
  );

  it("Given a draft saved before this change, then it opens with everything typed; its picked time shows under Pick a day", async () => {
    keepDraft({
      customerName: "Maria Lopez",
      price: "150",
      notes: "Dog",
      when: "scheduled",
      scheduledAt: "2026-12-19T20:00:00.000Z",
    });

    await open();

    expect(shownIn("phone")).toBe("718-555-0142");
    expect(shownIn("customerName")).toBe("Maria Lopez");
    expect(shownIn("price")).toBe("150");
    expect(shownIn("notes")).toBe("Dog");
    expect(picked("when")).toEqual(["Pick a day"]);
    expect(shownIn("day")).toBe("2026-12-19");
    expect(shownIn("time")).toBe("14:00");
  });

  it("Given the session ends, then every draft in the tab is gone, and another person never sees one", async () => {
    keepDraft();
    await open();
    await pressButton("Cancel");
    auth.userId = DANI;
    await reload();
    await openNewJob();
    const others = [shownIn("phone"), shownIn("address")];

    clearDrafts(sessionStorage);

    expect(others).toEqual(["", ""]);
    expect(invalidDraftKeys()).toEqual([]);
  });
});

/** A page that opens New job for a customer, as B469's button will. */
function Opener({ customer }: { customer: NewJobCustomer }) {
  const openFor = useOpenNewJob();
  return (
    <button type="button" data-opener onClick={() => openFor?.(customer)}>
      For customer
    </button>
  );
}
describe("New job for a customer (the door for B469)", () => {
  const sarah: NewJobCustomer = {
    businessId: A,
    phone: "+17185550142",
    name: "Sarah Miller",
    address: "12 Oak St, Austin, TX 78701",
  };
  async function openFor(
    customer: NewJobCustomer,
    businesses: BusinessActions | Record<string, readonly string[]> = { [A]: OWNER },
  ) {
    await render(businesses, <Opener customer={customer} />);
    await press(document.querySelector<HTMLElement>("[data-opener]"));
  }

  it("Given the opener is called with a customer, then New job opens with their phone, name and address filled in", async () => {
    await openFor(sarah);

    expect(shownIn("phone")?.replace(/\D/g, "")).toContain("7185550142");
    expect(shownIn("customerName")).toBe("Sarah Miller");
    expect(shownIn("address")).toBe(sarah.address);
  });

  it("Given a saved draft, then those three replace the draft's, what was typed for the earlier customer goes (Apt, Email, Notes, price, the job type's fields), the job id is new, and job type, When and Who gets it stay", async () => {
    keepDraft({
      customerName: "Old Name",
      phone: "7185550100",
      aptNote: "Apt 9",
      email: "old@example.com",
      notes: "Gate code 4411",
      price: "150",
      jobTypeId: AC,
      customFields: { unit: "Honda Civic 2019" },
      who: "none",
    });

    await openFor(sarah);
    await openMore();

    expect(shownIn("customerName")).toBe("Sarah Miller");
    expect(shownIn("address")).toBe(sarah.address);
    expect(shownIn("aptNote")).toBe("");
    expect(shownIn("customerEmail")).toBe("");
    expect(shownIn("notes")).toBe("");
    expect(shownIn("price")).toBe("");
    expect(shownIn("customFields.unit")).toBe("");
    expect(picked("jobTypeId")).toEqual(["AC service call"]);
    expect(picked("who")).toEqual(["Decide later"]);

    await pick("jobTypeId", "Drain cleaning");
    await pressMain();

    expect(bodyOf("createJob")?.id).toEqual(expect.any(String));
    expect(bodyOf("createJob")?.id).not.toBe(oldDraft().id);
  });

  it("Given a customer with no name or no address, then that field is empty, never the last draft's", async () => {
    keepDraft({ customerName: "Old Name", address: "1 Old St" });

    await openFor({ ...sarah, name: null, address: null });

    expect(shownIn("phone")?.replace(/\D/g, "")).toContain("7185550142");
    expect(shownIn("customerName")).toBe("");
    expect(shownIn("address")).toBe("");
  });

  it("Given a customer of business B, then the job, its draft and its lookups are B's", async () => {
    await openFor({ ...sarah, businessId: B }, { [A]: OWNER, [B]: OWNER });
    await pick("jobTypeId", "Drain cleaning");
    const keys = invalidDraftKeys();

    await pressMain();

    expect(keys).toEqual([draftKey(ME, B)]);
    expect(asked("listJobTypes").at(-1)?.input.query).toEqual({ businessId: B });
    expect(bodyOf("lookupCustomer")).toMatchObject({ businessId: B });
    expect(bodyOf("createJob")).toMatchObject({ businessId: B });
  });

  it("Given the toolbar's New job after it, then no customer is filled in by the opener", async () => {
    await openFor(sarah);
    const filled = shownIn("customerName");
    await pressButton("Cancel");
    sessionStorage.clear();

    await openNewJob();

    expect(filled).toBe("Sarah Miller");
    expect(shownIn("phone")).toBe("");
    expect(shownIn("customerName")).toBe("");
  });

  it("Given a customer of a business where the person has no `job.create`, then nothing of theirs is filled in", async () => {
    await openFor({ ...sarah, businessId: B }, { [A]: OWNER, [B]: ["job.view_all"] });

    expect(panel()).not.toBeNull();
    expect(shownIn("phone")).toBe("");
    expect(shownIn("customerName")).toBe("");
    expect(shownIn("address")).toBe("");
    expect(button("Add email, source or tax")).toBeDefined();
  });
});

describe("Permissions (display only; the API checks every call)", () => {
  const without = (action: string) => ({ [A]: OWNER.filter((one) => one !== action) });

  it("Given no `job.create` in any business, then there is no New job button", async () => {
    await render();
    const withIt = toolbarButton();

    await render(without("job.create"));

    expect(withIt).toBeDefined();
    expect(toolbarButton()).toBeUndefined();
  });

  it("Given no `job.assign`, then there is no Who gets it, no board read, and the button is Create job", async () => {
    await open(without("job.assign"));
    await fillJob();
    const label = clean(mainButton());

    await pressMain();

    expect(label).toBe("Create job");
    expect(asked("getBoard")).toHaveLength(0);
    expect(text()).not.toContain("Who gets it");
    expect(writes()).toEqual(["createJob"]);
  });

  it("Given no `job.accept`, then Me is not shown, and a draft that kept it reads Everyone free", async () => {
    keepDraft({ who: "me", techId: null });

    await open(without("job.accept"));

    expect(choice("who", "Everyone free")).toBeDefined();
    expect(choice("who", "I'll do it")).toBeUndefined();
    expect(picked("who")).toEqual(["Everyone free"]);
  });

  it("Given no `customer.view`, then no lookup is sent", async () => {
    await open(without("customer.view"));

    await type("phone", "7185550142");

    expect(asked("lookupCustomer")).toHaveLength(0);
    expect(fields().slice(0, 2)).toEqual(["phone", "customerName"]);
  });

  it("Given no `job.view_all`, then the board is not asked for and Everyone free sends the offer with no `techIds`", async () => {
    await open(without("job.view_all"));
    await fillJob();
    const line = who();

    const shown = choices("who").length;
    await pressButton("Send to free techs");

    expect(asked("getBoard")).toHaveLength(0);
    expect(line).toContain("It goes to every tech who takes offers.");
    expect(line).not.toContain("We check who is free");
    expect(asked("getFreeTechs")).toHaveLength(0);
    expect(bodyOf("sendOffers")).toEqual({ businessId: A });
    expect(shown).toBeGreaterThan(0);
  });
});

// B499. Spec: agent-os/specs/2026-12-23-2115-who-is-free-later. 2:00 PM in Chicago is 20:00 in UTC.
const TWO = "2026-12-18T20:00:00.000Z";
const FOUR = "2026-12-18T22:00:00.000Z";
const CHECK_LATER = "We check who is free when you send it";
/** Past the 250 ms the form waits after the last change. */
const afterPause = () => settle(50);
/** What was asked about who is free then, in order. */
const askedFree = () => asked("listTechsFreeAt").map((one) => one.input.query);
/** The techs in the card, each as its name and line. */
const rows = () =>
  [...(field("who")?.querySelectorAll('[role="checkbox"]') ?? [])]
    .map((one) => clean(one.children[1]))
    .filter((one) => !/^(Everyone|Nobody) /.test(one));
/** At 2:00 PM: Dani free until 5:15 PM, Mike free, Bo busy, Fay free but taking no offers. */
const freeThen = () =>
  freeAt(
    { techId: MIKE },
    { techId: DANI, freeUntil: "2026-12-18T23:15:00.000Z" },
    { techId: BUSY, isFree: false, takesOffers: false },
    { techId: OFF, takesOffers: false },
  );
const FREE_ROWS = ["Dani Reyes Free until 5:15 PM", "Mike Tan Free"];
const ALL_ROWS = [...FREE_ROWS, "Bo Busy Busy then", "Fay Off Not taking offers"];
const NAMES = ["Dani Reyes", "Mike Tan", "Bo Busy", "Fay Off"];
/** The board's five techs and a whole job for 2:00 PM today. */
async function openLater() {
  everyone();
  await open();
  await fillJob();
  await later();
}
const hold = () => {
  let land: (answer: ReturnType<typeof ok>) => void = () => undefined;
  const answer = new Promise<ReturnType<typeof ok>>((resolve) => {
    land = resolve;
  });
  return { answer, land: (value: ReturnType<typeof ok>) => land(value) };
};

describe("Everyone free, later", () => {
  beforeEach(() => {
    api.answers.listTechsFreeAt = freeThen;
  });

  it('Given Later today at 2:00 PM and a job type, then the techs are listed with their word at that time, free ones first, without the caller, the offer names who is free, and the button says "Send to 2 free techs"', async () => {
    await openLater();

    await afterPause();

    expect(askedFree()).toEqual([{ businessId: A, start: TWO, minutes: 60 }]);
    expect(rows()).toEqual(ALL_ROWS);
    expect(who()).toContain("Everyone free Dani and Mike");
    expect(clean(mainButton())).toBe("Send to 2 free techs");
  });

  it('Given Pick a day and a business in Chicago with the browser in New York, then `start` is that Chicago time in UTC, `minutes` is the shown length, and "Free until" is on the Chicago clock', async () => {
    vi.stubEnv("TZ", "America/New_York");
    api.answers.listTechsFreeAt = () =>
      freeAt({ techId: DANI, freeUntil: "2026-12-19T23:15:00.000Z" });
    await open();
    await fillJob();
    await openMore();
    await chooseLength("2 h");

    await pick("when", "Pick a day");
    await type("day", "2026-12-19");
    await type("time", "14:00");
    await afterPause();

    expect(askedFree()).toEqual([
      { businessId: A, start: "2026-12-19T20:00:00.000Z", minutes: 120 },
    ]);
    expect(rows()[0]).toBe("Dani Reyes Free until 5:15 PM");
  });

  it('Given "Send to 2 free techs" is pressed, then the job is made and one `sendOffers` goes with exactly those 2 ids and `only: free`', async () => {
    await openLater();
    await afterPause();

    await pressButton("Send to 2 free techs");

    expect(writes()).toEqual(["createJob", "sendOffers"]);
    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: TWO });
    expect(ids()).toEqual([MIKE, DANI].sort());
    expect(bodyOf("sendOffers")).toMatchObject({ businessId: A, only: "free" });
  });

  it("Given nobody is free then, then the card says so, the button asks who gets it and sends nothing; with Decide later only `createJob` is sent", async () => {
    api.answers.listTechsFreeAt = () =>
      freeAt({ techId: MIKE, isFree: false }, { techId: OFF, takesOffers: false });
    await openLater();
    await afterPause();
    const line = who();
    const label = clean(mainButton());
    await pressMain();
    const early = writes();

    await pick("who", "Decide later");
    await pressButton("Create job");

    expect(line).toContain("Nobody is free then");
    expect([label, early]).toEqual(["Next: who gets it?", []]);
    expect(writes()).toEqual(["createJob"]);
  });

  it("Given everyone on the list got busy before the send, when the API answers 409 `no_techs`, then the footer says the job was created but no tech can take it", async () => {
    api.answers.sendOffers = () => failed("no_techs");
    await openLater();
    await afterPause();

    await pressButton("Send to 2 free techs");

    expect(ids()).toEqual([MIKE, DANI].sort());
    expect(text()).toContain("The job was created, but no tech is available to take it now.");
    expect(button("Done")).toBeDefined();
  });

  it('Given no job type or no time is picked yet, or the time has passed, then nothing is asked and "We check who is free when you send it" shows', async () => {
    everyone();
    await open();
    await pick("when", "Later today");
    await afterPause();
    const noTime = [who(), askedFree().length] as const;
    await type("time", "14:00");
    await afterPause();
    const noType = [who(), askedFree().length] as const;
    await pick("jobTypeId", "Drain cleaning");
    await afterPause();
    const whole = [who(), askedFree().length] as const;

    vi.setSystemTime(new Date("2026-12-18T20:30:00Z"));
    await type("customerName", "Maria");
    await afterPause();

    expect(noTime).toEqual([expect.stringContaining(CHECK_LATER), 0]);
    expect(noType).toEqual([expect.stringContaining(CHECK_LATER), 0]);
    expect(whole).toEqual([expect.not.stringContaining(CHECK_LATER), 1]);
    expect(who()).toContain(CHECK_LATER);
    expect(askedFree()).toHaveLength(1);
  });

  it.each([
    ["the first read", 0],
    ["a later one, after a list", 1],
  ])(
    "Given the read fails, then that line shows, the button has no count and the send goes with `only: free` and no ids (%s)",
    async (_, goodReads) => {
      let reads = 0;
      api.answers.listTechsFreeAt = () => {
        reads += 1;
        return reads > goodReads ? failed("service_unavailable") : freeThen();
      };
      await openLater();
      await afterPause();
      if (goodReads > 0) await settle(10_100);
      const line = who();

      await pressButton("Send to free techs");

      expect(reads).toBe(goodReads + 1);
      expect(line).toContain(CHECK_LATER);
      expect(bodyOf("sendOffers")).toEqual({ businessId: A, only: "free" });
    },
  );

  it('Given the read is on its way, then "Loading your techs…" shows; pressing the button then sends `only: free` with no ids', async () => {
    api.answers.listTechsFreeAt = never;
    await openLater();
    await afterPause();
    const line = who();

    await pressButton("Send to free techs");

    expect(line).toContain("Loading your techs…");
    expect(bodyOf("sendOffers")).toEqual({ businessId: A, only: "free" });
  });
});

describe("The time changes", () => {
  beforeEach(() => {
    api.answers.listTechsFreeAt = freeThen;
  });

  it("Given a list for 2:00 PM, when the time is changed to 4:00 PM, then the list and the count are gone at once", async () => {
    await openLater();
    await afterPause();
    const before = [rows(), clean(mainButton())];

    await type("time", "16:00");

    // Not asked yet: it is the change that took them away.
    expect(askedFree()).toHaveLength(1);
    expect(before).toEqual([ALL_ROWS, "Send to 2 free techs"]);
    expect([rows(), clean(mainButton())]).toEqual([NAMES, "Send to free techs"]);
  });

  it("Given three changes of the time within 250 ms, then only the last one is asked", async () => {
    await openLater();
    await type("time", "15:00");
    await type("time", "16:00");
    const early = askedFree().length;

    await afterPause();

    expect(early).toBe(0);
    expect(askedFree()).toEqual([{ businessId: A, start: FOUR, minutes: 60 }]);
  });

  it("Given the answer for 2:00 PM comes after the one for 4:00 PM, then 4:00 PM's list stays", async () => {
    const two = hold();
    const four = hold();
    api.answers.listTechsFreeAt = ({ query }) => (query?.start === TWO ? two.answer : four.answer);
    await openLater();
    await afterPause();
    await type("time", "16:00");
    await afterPause();

    four.land(freeAt({ techId: MIKE }));
    await settle();
    two.land(freeThen());
    await settle();

    expect(askedFree().map((query) => query?.start)).toEqual([TWO, FOUR]);
    expect(rows()[0]).toBe("Mike Tan Free");
    expect(clean(mainButton())).toBe("Send to Mike");
  });

  it("Given the job type or Length is changed, then it is asked again with the new minutes", async () => {
    api.answers.listJobTypes = () =>
      ok({ jobTypes: [typeNamed("Drain cleaning", 1), typeNamed("Rekey", 2, 30)] });
    await openLater();
    await afterPause();

    await pick("jobTypeId", "Rekey");
    await afterPause();
    await openMore();
    await chooseLength("2 h");
    await afterPause();

    expect(askedFree()).toEqual(
      [60, 30, 120].map((minutes) => ({ businessId: A, start: TWO, minutes })),
    );
  });

  it("Given When goes back to Now, then the board's free techs show and the send is as before", async () => {
    api.answers.listTechsFreeAt = () => freeAt({ techId: BUSY });
    await openLater();
    await afterPause();
    const then = rows();

    await pick("when", "Now");
    const now = rows();
    await pressButton("Send to 2 free techs");

    expect(then[0]).toBe("Bo Busy Free");
    expect(now.slice(0, 3)).toEqual([...FREE_ROWS, "Bo Busy On a job now"]);
    expect(ids()).toEqual([MIKE, DANI].sort());
    expect(bodyOf("sendOffers")?.only).toBe("taking_offers");
  });

  it("Given the form stays open and visible for 60 seconds, then it is asked again; hidden, then it is not", async () => {
    await openLater();
    await afterPause();
    const first = askedFree().length;
    await settle(10_100);
    const afterMinute = askedFree().length;

    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await settle(30_000);

    expect([first, afterMinute]).toEqual([1, 2]);
    expect(askedFree()).toHaveLength(2);
  });

  // Hidden, so no minute read moves the form: only the clock does. A browser timer holds 24.8 days.
  it.each([
    ["later today", null, "2026-12-18T20:00:00.000Z"],
    ["40 days away", "2027-01-27", "2027-01-27T20:00:00.000Z"],
  ])(
    "Given a list and nothing is touched, when the chosen time passes, then the list and the count are gone (%s)",
    async (_, day, start) => {
      await openLater();
      if (day) {
        await pick("when", "Pick a day");
        await type("day", day);
        await type("time", "14:00");
      }
      await afterPause();
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      const left = Date.parse(start) - Date.now();
      await settle((left - 60_000) / 6);
      const before = [rows(), clean(mainButton())];

      await settle(10_100);

      expect(before).toEqual([ALL_ROWS, "Send to 2 free techs"]);
      expect(rows()).toEqual(NAMES);
      expect(who()).toContain(CHECK_LATER);
      expect(clean(mainButton())).not.toContain("2");
    },
  );
});

describe("Picked techs who are off at the new time", () => {
  it("Given two picked and both are off then, then the button asks who gets it, never everyone", async () => {
    api.answers.listTechsFreeAt = () =>
      freeAt({ techId: MIKE, takesOffers: false }, { techId: DANI, takesOffers: false });
    keepDraft({
      who: "few",
      techIds: [MIKE, DANI],
      when: "scheduled",
      scheduledAt: "2026-12-19T20:00:00.000Z",
    });
    await open();
    await afterPause();
    await settle(1000);

    expect(picked("who")).toEqual([]);
    expect(clean(mainButton())).toBe("Next: who gets it?");
  });
});

describe("A tech by name, later", () => {
  beforeEach(() => {
    api.answers.listTechsFreeAt = freeThen;
  });
  async function openOneTech() {
    await openLater();
    await afterPause();
  }

  it('Given a later time, then every tech but the caller is listed with "Free", "Free until 5:15 PM", "Busy then" or "Not taking offers"', async () => {
    await openOneTech();

    expect(rows()).toEqual(ALL_ROWS);
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech who is off that day, then the list says until when", async () => {
    api.answers.listTechsFreeAt = () =>
      freeAt({ techId: MIKE, isFree: false, offUntil: "2027-01-02" });
    await openOneTech();

    expect(rows().join()).toContain("Off through Jan 2");
  });

  it('Given a tech who is "Busy then", when they are picked and sent, then `assignJob` goes with `allowOverlap` false and `tech_busy` shows its dialog', async () => {
    api.answers.assignJob = () => failed("tech_busy", [{ path: "busyJobIds", message: B }]);
    await openOneTech();
    const listed = rows();

    await pick("who", "Bo Busy");
    await pressButton("Assign to Bo");

    expect(listed).toContain("Bo Busy Busy then");
    expect(bodyOf("assignJob")).toEqual({ businessId: A, techId: BUSY, allowOverlap: false });
    expect(clean(document.querySelector('[role="alertdialog"]'))).toContain("Bo Busy is busy then");
  });

  it("Given a picked tech, when the time is changed, then they stay picked", async () => {
    api.answers.listTechsFreeAt = ({ query }) =>
      freeAt({ techId: MIKE, isFree: query?.start === TWO });
    await openOneTech();
    await pick("who", "Mike Tan");
    const before = picked("who");

    await type("time", "16:00");
    const during = [picked("who"), clean(mainButton())];
    await afterPause();

    expect(before).toEqual(["Mike Tan"]);
    expect(during).toEqual([["Mike Tan"], "Assign to Mike"]);
    expect(picked("who")).toEqual(["Mike Tan"]);
    expect(who()).toContain("Mike is busy then");
    expect(clean(mainButton())).toBe("Assign to Mike");
  });

  it("Given the read fails, then the names show with no line and can be picked", async () => {
    api.answers.listTechsFreeAt = () => failed("service_unavailable");
    await openOneTech();
    const listed = rows();

    await pick("who", "Mike Tan");
    await pressButton("Assign to Mike");

    expect(askedFree()).toHaveLength(1);
    expect(listed).toEqual(NAMES);
    expect(bodyOf("assignJob")).toMatchObject({ techId: MIKE });
  });
});

// Each asks once first, so "not sent" is not just a form that never asks.
describe("Who is free later is not asked", () => {
  beforeEach(() => {
    api.answers.listTechsFreeAt = freeThen;
  });

  it("Given Now, then `listTechsFreeAt` is not sent", async () => {
    await openLater();
    await afterPause();
    const before = askedFree().length;

    await pick("when", "Now");
    await settle(10_100);

    expect(before).toBe(1);
    expect(askedFree()).toHaveLength(1);
  });

  it.each([
    ["job.assign", null, undefined],
    ["job.view_all", "It goes to every tech who takes offers.", { businessId: A }],
  ])(
    "Given no `job.assign` or no `job.view_all`, then it is not sent and the form is as before (%s)",
    async (action, line, sent) => {
      await openLater();
      await afterPause();
      const withIt = askedFree().length;
      await pressButton("Cancel");
      sessionStorage.clear();

      await open({ [A]: OWNER.filter((one) => one !== action) });
      await fillJob();
      await later();
      await afterPause();
      const shown = field("who") && who();
      await pressMain();

      expect(withIt).toBe(1);
      expect(askedFree()).toHaveLength(1);
      expect(shown).toEqual(line && expect.stringContaining(line));
      expect(bodyOf("sendOffers")).toEqual(sent);
      expect(asked("createJob")).toHaveLength(1);
    },
  );

  it('Given the board failed, then "It goes to every tech who takes offers." shows and the send has no ids and no `only`, as before', async () => {
    await openLater();
    await afterPause();
    const withBoard = askedFree().length;
    api.answers.getBoard = () => failed("service_unavailable");
    await reload();
    await openNewJob();
    await afterPause();
    const line = who();

    await pressButton("Send to free techs");

    expect(withBoard).toBe(1);
    expect(askedFree()).toHaveLength(1);
    expect(line).toContain("It goes to every tech who takes offers.");
    expect(bodyOf("sendOffers")).toEqual({ businessId: A });
  });
});
