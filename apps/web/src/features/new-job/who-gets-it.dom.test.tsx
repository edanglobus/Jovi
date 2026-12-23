// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short (When, Who gets it, Sending and drafts, the
// opener, Permissions). Markup assumed: see test/new-job.fake.ts.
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
  clean,
  client,
  DANI,
  draftKey,
  errorOf,
  failed,
  field,
  fields,
  fillJob,
  freeTechsOf,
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
  writes,
} from "../../../test/new-job.fake";
import { type NewJobCustomer, useOpenNewJob } from "../ui";
import { clearDrafts } from "./draft-store";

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

  it('Given a time that has passed, or a Later today draft from yesterday, then "Pick a time later than now" shows and nothing is sent', async () => {
    await open();
    await fillJob();
    await pick("when", "Later today");
    await type("time", "08:00");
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
  it('Given `job.assign` and Now, then All free techs is picked and lists the board\'s free techs, without the caller, a tech on a job or one not taking offers, with "Free" or "Free until 5:15 PM"', async () => {
    everyone();

    await open();

    expect(picked("who")).toEqual(["All free techs"]);
    expect(who()).toContain("Mike Tan");
    expect(who()).toContain("Dani Reyes");
    expect(who()).toContain("Free until 5:15 PM");
    expect(who().replace("All free techs", "")).toMatch(/Mike Tan ?Free/);
    for (const name of ["Olga Owner", "Bo Busy", "Fay Off"]) expect(who()).not.toContain(name);
  });

  it('Given 2 free techs and Now, when "Send to 2 free techs" is pressed, then the job is made and `sendOffers` gets exactly those 2 ids', async () => {
    everyone();
    await open();
    await fillJob();

    await pressButton("Send to 2 free techs");

    expect(writes()).toEqual(["createJob", "sendOffers"]);
    expect(ids()).toEqual([MIKE, DANI].sort());
  });

  it("Given a later time, then no list and no count show; the job is made, `getFreeTechs` is asked, and only those free then get the offer", async () => {
    api.answers.getFreeTechs = () =>
      freeTechsOf([
        { id: MIKE, name: "Mike Tan" },
        { id: ME, name: "Olga Owner" },
        { id: OFF, name: "Fay Off" },
        { id: DANI, name: "Dani Reyes", overlapMinutes: 30 },
      ]);
    everyone();
    await open();
    await fillJob();

    await later();
    const before = who();
    await pressButton("Send to free techs");

    expect(before).toContain("We check who is free when you send it");
    expect(before).not.toContain("Mike Tan");
    expect(api.calls.map((one) => one.route)).toContain("getFreeTechs");
    expect(writes()).toEqual(["createJob", "sendOffers"]);
    expect(ids()).toEqual([MIKE]);
  });

  it("Given a later time and no one free then, then the footer says the job was created but no tech can take it, with Done", async () => {
    api.answers.getFreeTechs = () =>
      freeTechsOf([{ id: MIKE, name: "Mike Tan", overlapMinutes: 60 }]);
    await open();
    await fillJob();
    await later();

    await pressMain();

    expect(text()).toContain("The job was created, but no tech is available to take it now.");
    expect(button("Done")).toBeDefined();
    expect(writes()).toEqual(["createJob"]);
  });

  it("Given Now and no one free, then the line says so, the button is Create job, and only `createJob` is sent", async () => {
    nobodyFree();
    await open();
    await fillJob();
    const line = who();
    const label = clean(mainButton());

    await pressMain();

    expect(line).toContain("No tech is free now. The job will wait for you in Needs you.");
    expect(label).toBe("Create job");
    expect(writes()).toEqual(["createJob"]);
  });

  it('Given One tech, then the button is off and reads "Pick a tech" until one is picked, then "Assign to Mike" sends `assignJob` for Mike', async () => {
    await open();
    await fillJob();
    await pick("who", "One tech");
    const off = [clean(mainButton()), mainButton()?.disabled];

    await pick("who", "Mike Tan");
    const label = clean(mainButton());
    await pressMain();

    expect(off).toEqual(["Pick a tech", true]);
    expect(label).toBe("Assign to Mike");
    expect(writes()).toEqual(["createJob", "assignJob"]);
    expect(bodyOf("assignJob")).toMatchObject({ businessId: A, techId: MIKE });
  });

  it("Given Me, then `assignJob` gets the caller's id; given Decide later, then only `createJob` is sent", async () => {
    await open();
    await fillJob();
    await pick("who", "Me");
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
      await pick("who", "One tech");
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

  it("Given the board fails, then One tech says so with Try again, and All free techs sends the offer with no `techIds`, so the API picks who takes offers", async () => {
    api.answers.getBoard = () => failed("service_unavailable");
    await open();
    await fillJob();
    await pick("who", "One tech");
    const broken = [who(), buttonIn(field("who"), "Try again")] as const;

    await pick("who", "All free techs");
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
    "Given the board is still loading, when All free techs is sent, then the offer goes with no `techIds` (%s)",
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

  it.each([
    ["Now", false],
    ["a later time", true],
  ])(
    "Given a tech stopped taking offers after the board was read, when the API refuses the offer, then the board is read again and the offer goes once more to those still taking offers (%s)",
    async (_, isLater) => {
      await open();
      await fillJob();
      if (isLater) await later();
      const label = clean(mainButton());
      api.off = [DANI];
      api.answers.getBoard = () =>
        ok(
          board({
            techs: [tech(DANI, "Dani Reyes", { available: false }), tech(MIKE, "Mike Tan")],
          }),
        );

      await pressButton(label);

      expect(writes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
      expect(ids(0)).toEqual([MIKE, DANI].sort());
      expect(ids(1)).toEqual([MIKE]);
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
    await pick("who", "Me");
    await pressMain();

    await pressButton("Try again");

    expect(writes()).toEqual(["createJob", "assignJob", "assignJob"]);
    expect(panel()).toBeNull();
  });

  it("Given a 400 on an offer, then the footer says the job was created but not sent, with the API's words and Done", async () => {
    api.answers.sendOffers = () =>
      failed(
        "validation_failed",
        [{ path: "techIds.0", message: "Not available" }],
        "Mike is unavailable",
      );
    await open();
    await fillJob();

    await pressButton("Send to 2 free techs");

    expect(text()).toContain("The job was created, but it wasn't sent.");
    expect(text()).toContain("Mike is unavailable");
    expect(document.activeElement).toBe(button("Done"));
  });
});

describe("Sending and drafts", () => {
  it('Given phone, address or job type is empty, when the main button is pressed, then nothing is sent and each shows "Required"', async () => {
    await open();
    const label = clean(mainButton());

    await pressMain();

    expect(label).toBe("Send to 2 free techs");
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
      expect(shownIn("phone")).toBe("(718) 555-0142");
      if (way === "Escape") await pressEscape();
      else await pressButton(way);
      expect(panel()).toBeNull();
    },
  );

  it("Given a job was made and Try again is on its way, when Done or Escape is pressed, then the form stays open until the answer", async () => {
    api.answers.assignJob = () => failed("service_unavailable");
    await open();
    await fillJob();
    await pick("who", "Me");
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
    await pick("who", "Me");
    await pressMain();
    const warned = text();
    await type("phone", "(718) 555-0199");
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

    expect(shownIn("phone")).toBe("(718) 555-0142");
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
    for (const key of ["dashboard", "calendar", "jobs"]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: [key] });
    }
  });

  it.each(["Close", "Escape", "Done"])(
    "Given the job was made but its next step failed, when X, Escape or Done is pressed, then the next New job starts empty (%s)",
    async (way) => {
      api.answers.assignJob = () => failed("job_not_open");
      await open();
      await fillJob();
      await pick("who", "Me");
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

    expect(shownIn("phone")).toBe("(718) 555-0142");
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
    await pick("who", "One tech");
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
    expect(button("Add price, notes or source")).toBeDefined();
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

  it("Given no `job.accept`, then Me is not shown, and a draft that kept it reads All free techs", async () => {
    keepDraft({ who: "me", techId: null });

    await open(without("job.accept"));

    expect(choice("who", "All free techs")).toBeDefined();
    expect(choice("who", "Me")).toBeUndefined();
    expect(picked("who")).toEqual(["All free techs"]);
  });

  it("Given no `customer.view`, then no lookup is sent", async () => {
    await open(without("customer.view"));

    await type("phone", "7185550142");

    expect(asked("lookupCustomer")).toHaveLength(0);
    expect(fields().slice(0, 2)).toEqual(["phone", "customerName"]);
  });

  it("Given no `job.view_all`, then the board is not asked for and All free techs sends the offer with no `techIds`", async () => {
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
