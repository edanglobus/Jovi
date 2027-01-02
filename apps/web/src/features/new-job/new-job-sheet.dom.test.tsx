// Spec: agent-os/specs/2026-12-28-1400-servlex-look (New job on the web, B908): the form beside the team's day, on
// the real shell. What is sent for each choice is today's form (who-gets-it.dom.test.tsx, new-job-slot.dom.test.tsx).
// Now is 9:00 AM, Friday Dec 18 2026, Chicago.
import { type CalendarJob, createClockStore } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../test/board.fake";
import { stubWindowWidth } from "../../../test/match-media.fake";
import {
  A,
  api,
  asked,
  B,
  bodyOf,
  button,
  buttonIn,
  clean,
  DANI,
  defaults,
  failed,
  field,
  freeAt,
  input,
  keepDraft,
  ME,
  MIKE,
  mainButton,
  maria,
  never,
  newLook,
  OWNER,
  ok,
  open,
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
  text,
  theJob,
  type,
  writes,
} from "../../../test/new-job.fake";
import { loadMessagePlace, useOpenNewJob } from "../ui";
import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

beforeAll(async () => {
  await Promise.all([loadNewJob(), loadMessagePlace()]);
});
beforeEach(() => {
  setUp();
  newLook.isOn = true;
});
afterEach(() => {
  tearDown();
  vi.unstubAllGlobals();
});

const at = (clock: string, day = "2026-12-18") =>
  new Date(`${day}T${clock}:00-06:00`).toISOString();
const job = (techId: string, name: string, clock: string, parts: Partial<CalendarJob> = {}) =>
  ({
    id: `0193b6a0-7c00-7000-8000-00000000${clock.replace(":", "")}`,
    number: 1001,
    status: "accepted",
    urgent: false,
    techId,
    jobType: { name: "Rekey", icon: "key" },
    address: "1 Main St",
    start: at(clock),
    minutes: 60,
    quotedPriceCents: null,
    offeredTo: 0,
    customerName: name,
    lateSince: null,
    techPhone: null,
    ...parts,
  }) as CalendarJob;
const dayWith = (...jobs: CalendarJob[]) => {
  api.answers.getCalendar = ({ query }) =>
    ok({
      timeZone: "America/Chicago",
      from: query?.from,
      days: 1,
      techs: [],
      jobs: jobs.filter((one) => one.start.startsWith(String(query?.from))),
    });
};
const THIRD = "0193b6a0-7c00-7000-8000-000000000a03";
const OWNER_WITHOUT_ASSIGN = { [A]: OWNER.filter((action) => action !== "job.assign") };
const found = (id: string, name: string | null, phone: string, lastAddress: string) => ({
  id,
  name,
  company: null,
  phone,
  businessId: A,
  pastJobCount: 2,
  spentCents: 0,
  lastJob: { start: at("08:00"), jobType: "Rekey" },
  lastAddress,
});

const column = (name: string) =>
  panel()?.querySelector<HTMLElement>(`[role="group"][aria-label="${name}"]`) ?? null;
const columns = () =>
  [...(field("who")?.querySelectorAll('[role="group"] [role="group"]') ?? [])].map((one) =>
    one.getAttribute("aria-label"),
  );
/** The line under each name. */
const lines = () =>
  Object.fromEntries(
    columns().map((name) => [name, clean(column(name ?? "")?.querySelector(".text-caption"))]),
  );
/** The small sheet over the form. */
const float = () => document.querySelector<HTMLElement>("[data-float]:not([data-closed])");
const row = (start: string) =>
  [...(panel()?.querySelectorAll<HTMLElement>("[aria-haspopup='dialog']") ?? [])].find((one) =>
    clean(one).startsWith(start),
  );
const inFloat = (words: string) =>
  [...(float()?.querySelectorAll<HTMLElement>("button, [role='radio']") ?? [])].find(
    (one) => clean(one) === words || one.getAttribute("aria-label") === words,
  );
const wheel = (label: string) =>
  float()?.querySelector<HTMLElement>(`[role="spinbutton"][aria-label="${label}"]`);
const turn = (label: string, value: string) =>
  press(wheel(label)?.querySelector<HTMLElement>(`[data-value="${value}"]`));
async function typeInFloat(name: string, value: string) {
  const target = float()?.querySelector<HTMLInputElement>(`[name="${name}"]`);
  if (!target) throw new Error(`no field ${name}`);
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), "value")?.set;
  act(() => {
    set?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}
const clock = (saved: "12" | "24") =>
  createClockStore({ getItem: () => saved, setItem: () => undefined });
const landed = () => clean(field("who")?.querySelector("[data-picked]"));
const options = () =>
  [...(panel()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
    .filter((one) => one.closest("[hidden]") === null)
    .map((one) => clean(one));
const option = (start: string) =>
  [...(panel()?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
    .filter((one) => one.closest("[hidden]") === null)
    .find((one) => clean(one).startsWith(start));
const focusOn = (name: string) => act(async () => input(name)?.focus());
const key = (name: string) =>
  act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }),
    ),
  );
/** A page that opens New job as the calendar does. */
function Opener({ businessId = A }: { businessId?: string }) {
  const openNew = useOpenNewJob();
  const slot = { businessId, scheduledAt: at("14:00"), techId: MIKE };
  return (
    <button type="button" data-from-slot onClick={() => openNew?.(undefined, slot)}>
      Slot
    </button>
  );
}
async function fillRest() {
  await type("phone", "7185550142");
  await type("address", "412 7th Ave");
  await pick("jobTypeId", "Drain cleaning");
}

describe("New job in the new look: who it is for", () => {
  it("Given New job opens, then phone, name and address are fields of their own with Phone ready to type in, and a latest customer is one press", async () => {
    api.answers.searchCustomers = () =>
      ok({
        items: [found(maria.id, "Maria Lopez", maria.phone, "412 7th Ave, Brooklyn")],
        nextCursor: null,
        total: 1,
      });
    api.answers.lookupCustomer = () => ok({ customer: maria });
    await open();
    expect(["phone", "customerName", "address"].map(shownIn)).toEqual(["", "", ""]);
    expect(document.activeElement).toBe(input("phone"));
    expect(options()).toEqual([]);

    expect(clean(field("latest"))).toContain("Maria Lopez");
    await pick("latest", "Maria Lopez");
    expect(["phone", "customerName", "address"].map(shownIn)).toEqual([
      "718-555-0142",
      "Maria Lopez",
      "412 7th Ave, Brooklyn 11215",
    ]);
    expect(clean(field("customer"))).toContain("past job");
    expect(field("latest")).toBeNull();
  });

  it("Given a name is typed, then who fits it shows with the typed part marked; a pick fills the three fields, and the page says Came back", async () => {
    api.answers.searchCustomers = ({ body }) =>
      ok(
        body?.q === "lop"
          ? {
              items: [found(maria.id, "Maria Lopez", maria.phone, "412 7th Ave, Brooklyn 11215")],
              nextCursor: null,
              total: 3,
            }
          : { items: [], nextCursor: null, total: 0 },
      );
    api.answers.lookupCustomer = () => ok({ customer: maria });
    await open();
    await focusOn("customerName");
    await type("customerName", "lop");
    await settle(100);

    expect(clean(option("Maria")?.querySelector(".text-text-link"))).toBe("Lop");
    expect(text()).toContain("2 more. Keep typing to find them.");
    await press(option("Maria"));

    expect(["phone", "customerName", "address"].map(shownIn)).toEqual([
      "718-555-0142",
      "Maria Lopez",
      "412 7th Ave, Brooklyn 11215",
    ]);
    expect(clean(row("Source"))).toBe("Source Came back");
  });

  it("Given a known customer with a note, when another number is typed, then nothing of the first one is left", async () => {
    api.answers.lookupCustomer = (input) =>
      ok({ customer: JSON.stringify(input).includes("7185550142") ? maria : null });
    await open();
    await type("phone", "7185550142");
    await settle(100);
    await press(row("Note and more"));
    await typeInFloat("notes", "Gate code 4411");
    expect(clean(row("Note and more"))).toContain("Gate code 4411");

    await type("phone", "512-201-9999");
    await settle(100);

    expect(shownIn("phone")).toBe("512-201-9999");
    expect([shownIn("address"), shownIn("customerName")]).toEqual(["", ""]);
    expect(clean(row("Note and more"))).not.toContain("4411");
    expect(clean(row("Source"))).not.toContain("Came back");
  });

  it("Given a part of a number is typed, then its part of the line is marked", async () => {
    api.answers.searchCustomers = () =>
      ok({
        items: [found(maria.id, "Maria Lopez", maria.phone, "412 7th Ave, Brooklyn 11215")],
        nextCursor: null,
        total: 1,
      });
    await open();
    await focusOn("phone");
    await type("phone", "718555");
    await settle(100);

    expect(shownIn("phone")).toBe("718-555");
    expect(clean(option("Maria")?.querySelector(".text-text-link"))).toBe("718-555");
  });

  it("Given a street is typed first, then who lives there is first in its list, over the page; a press picks them", async () => {
    api.answers.searchCustomers = ({ body }) =>
      ok({
        items: body?.q
          ? [found(maria.id, "Maria Lopez", maria.phone, "412 7th Ave, Brooklyn 11215")]
          : [],
        nextCursor: null,
        total: 1,
      });
    api.answers.lookupCustomer = () => ok({ customer: maria });
    await open();
    await type("address", "412 7th");
    await settle(300);
    const inPage = field("matches");
    const said = clean(field("address"));
    await press(option("Maria Lopez") ?? null);

    expect(inPage).toBeNull();
    expect(said).not.toContain("No address found");
    expect([shownIn("phone"), shownIn("customerName")]).toEqual(["718-555-0142", "Maria Lopez"]);
  });

  it("Given a street with somebody there and addresses that fit, then the person comes first, and a line under the list says there are more", async () => {
    api.answers.searchCustomers = ({ body }) =>
      ok({
        items: body?.q ? [found(maria.id, "Maria Lopez", maria.phone, "412 7th Ave")] : [],
        nextCursor: null,
        total: 3,
      });
    const place = { placeId: "p1", mainText: "412 7th Ave", secondaryText: "Brooklyn, NY" };
    api.answers.suggestAddresses = () =>
      ok({ suggestions: [{ ...place, text: "412 7th Ave, Brooklyn, NY" }] });
    await open();
    await focusOn("address");
    await type("address", "412 7th");
    await settle(600);

    expect(options()).toEqual([
      expect.stringMatching(/^Maria Lopez,/),
      "412 7th Ave, Brooklyn, NY",
    ]);
    expect(clean(field("address"))).toContain("2 more");
    expect(clean(option("Maria")?.parentElement ?? null)).not.toContain("2 more");
  });

  it("Given a number nobody has, when a digit of it goes, then the fields and what is in them stay", async () => {
    await open();
    await type("phone", "7185550142");
    await type("customerName", "Grace Kim");
    await type("phone", "718555014");

    expect([shownIn("phone"), shownIn("customerName")]).toEqual(["718-555-014", "Grace Kim"]);
  });

  it("Given the arrow keys, then they move, Enter picks, and Escape closes the list but not the form", async () => {
    await open();
    await focusOn("customerName");
    await type("customerName", "Nora");
    await settle(100);
    await key("Escape");
    expect(options()).toEqual([]);
    expect(panel()).not.toBeNull();

    await key("ArrowDown");
    expect(input("customerName")?.getAttribute("aria-activedescendant")).toBe(
      option("New customer")?.id,
    );
    await key("Enter");
    await settle();

    expect(shownIn("customerName")).toBe("Nora");
    expect(document.activeElement).toBe(input("phone"));
  });

  it("Given a part of a number and New customer, then the focus stays there; with the whole number it goes to the name", async () => {
    await open();
    await focusOn("phone");
    await type("phone", "718555");
    await press(option("New customer"));
    expect(document.activeElement).toBe(input("phone"));

    await type("phone", "7185550142");
    await press(option("New customer"));
    expect(document.activeElement).toBe(input("customerName"));
  });

  it("Given who may not see customers, then the three fields show at once and nothing is searched", async () => {
    await open({ [A]: OWNER.filter((one) => one !== "customer.view") });

    expect([input("phone"), input("customerName"), input("address")]).not.toContain(null);
    await focusOn("phone");
    expect(options()).toEqual([]);
    expect(asked("searchCustomers")).toHaveLength(0);
  });

  it("Given a send with nothing typed, then the focus goes to the phone, which says what is missing", async () => {
    await open();
    await pressMain();

    expect(document.activeElement).toBe(input("phone"));
    expect(clean(panel()?.querySelector('[data-error="phone"]'))).not.toBe("");
  });

  it("Given a phone with 8 digits, when the field is left, then the digits stay, 2 are missing, and the button says to fix it", async () => {
    await open();
    await focusOn("phone");
    await type("phone", "20255501");
    expect(text()).not.toContain("digits missing");
    await focusOn("customerName");

    expect(shownIn("phone")).toBe("202-555-01");
    expect(clean(field("phone"))).toContain("2 digits missing");
    expect(clean(mainButton())).toBe("Fix the phone");
  });
});

describe("New job in the new look: when, what and how much", () => {
  it("Given When, then Now is picked; Other time opens on the next whole hour and is still Now until it is turned", async () => {
    await open();
    expect([...(field("when")?.querySelectorAll('[role="radio"]') ?? [])].map(clean)).toEqual([
      "Now",
      "Other time",
    ]);
    await pick("when", "Other time");

    expect(wheel("Hour")?.getAttribute("aria-valuetext")).toBe("10");
    expect(float()?.textContent).toContain("December 2026");
    await pick("when", "Other time");
    expect(float()).toBeNull();
    expect(picked("when")).toEqual(["Now"]);
  });

  it("Given a day, an hour and minutes are turned, then the pill says them, the day beside the form is that one, and that is sent", async () => {
    dayWith();
    await open();
    await fillRest();
    await pick("when", "Other time");
    await press(float()?.querySelector<HTMLElement>('[data-day="2026-12-21"]'));
    await turn("Hour", "1");
    await turn("Minutes", "30");
    await turn("AM or PM", "PM");

    expect(picked("when")).toEqual(["Mon, Dec 21, 1:30 PM"]);
    expect(clean(field("who"))).toContain("Who goes? Mon, Dec 21");
    await pressMain();
    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: at("13:30", "2026-12-21") });
  });

  it("Given a 24-hour clock, then the hours go from 00 to 23 with no AM or PM, and the pill says 14:30", async () => {
    clock("24");
    await open();
    await pick("when", "Other time");
    const isHalfThere = wheel("AM or PM") !== null;
    await turn("Hour", "14");
    await turn("Minutes", "30");

    expect(isHalfThere).toBe(false);
    expect(wheel("Hour")?.querySelectorAll("[data-value]")).toHaveLength(24);
    expect(picked("when")).toEqual(["Today, 14:30"]);
    clock("12");
  });

  it("Given the arrow keys on a wheel, then it turns; a time that has passed is the next 5 minutes", async () => {
    await open();
    await pick("when", "Other time");
    await act(async () => wheel("Hour")?.focus());
    await key("ArrowUp");
    expect(picked("when")).toEqual(["Today, 11:00 AM"]);

    await turn("Hour", "8");
    expect(picked("when")).toEqual(["Today, 9:05 AM"]);
  });

  it("Given Now is pressed after another time, then it is now again", async () => {
    await open();
    await pick("when", "Other time");
    await turn("Hour", "11");
    await pick("when", "Now");

    expect(picked("when")).toEqual(["Now"]);
    expect(float()).toBeNull();
  });

  it("Given a price, then it stays when the job type changes and is tidied when left; the usual price is said until then", async () => {
    await open();
    await pick("jobTypeId", "AC service call");
    expect(input("price")?.placeholder).toBe("Usually $120 to $220");
    await focusOn("price");
    await type("price", "150");
    await focusOn("phone");
    expect(shownIn("price")).toBe("$150");

    await pick("jobTypeId", "Drain cleaning");
    expect(shownIn("price")).toBe("$150");
  });

  it("Given a source is picked, then the sheet closes and the row says it, also for a customer who came back", async () => {
    api.answers.lookupCustomer = () => ok({ customer: maria });
    await open();
    await fillRest();
    await settle(100);
    expect(clean(row("Source"))).toBe("Source Came back");
    await press(row("Source"));
    await press(inFloat("Yelp"));

    expect(float()).toBeNull();
    expect(clean(row("Source"))).toBe("Source Yelp");
    await pressMain();
    expect(bodyOf("createJob")).toMatchObject({ leadSource: "yelp" });
  });

  it("Given what most jobs don't need is filled in, then the row Note and more says it, and it is sent", async () => {
    await open();
    await fillRest();
    await press(row("Note and more"));
    await typeInFloat("notes", "Dog in the yard");
    await typeInFloat("aptNote", "4B");
    await press(float()?.querySelector<HTMLElement>('[role="switch"]'));
    await key("Escape");

    expect(float()).toBeNull();
    expect(panel()).not.toBeNull();
    expect(clean(row("Note and more"))).toBe("Note and more Dog in the yard, Urgent, 4B");
    await pressMain();
    expect(bodyOf("createJob")).toMatchObject({ notes: "Dog in the yard", urgent: true });
  });

  it("Given an email, a tax and a length, then the row Note and more says them too", async () => {
    await open();
    await fillRest();
    await press(row("Note and more"));
    await typeInFloat("customerEmail", "maria@example.com");
    await typeInFloat("tax", "7");
    await key("Escape");

    expect(clean(row("Note and more"))).toContain("maria@example.com");
    expect(clean(row("Note and more"))).toContain("7%");
  });

  it("Given a wrong email behind the row, when the API refuses it, then the row says so and has the focus", async () => {
    api.answers.createJob = () =>
      failed("validation_failed", [{ path: "customerEmail", message: "Not an email" }]);
    await open();
    await fillRest();
    await press(row("Note and more"));
    await typeInFloat("customerEmail", "maria@");
    await key("Escape");
    await pressMain();

    expect(text()).toContain("Check this");
    expect(document.activeElement).toBe(row("Note and more"));
  });

  it("Given a car and another type's questions, then each type shows only its own, the car is kept, and only the picked type's are sent", async () => {
    const ask = (key: string, label: string, kind: string) => ({
      key,
      label,
      type: kind,
      required: false,
    });
    api.answers.listJobTypes = (input) => {
      const given = defaults().listJobTypes?.(input) as { value: { jobTypes: object[] } };
      const [base] = given.value.jobTypes;
      const typeOf = (end: string, name: string, fields: object[]) => ({
        ...base,
        id: `0193b6a0-7c00-7000-8000-0000000009${end}`,
        name,
        fields,
      });
      return ok({
        jobTypes: [
          typeOf("01", "Car key", [
            ask("vehicle_make", "Make", "text"),
            ask("vehicle_model", "Model", "text"),
          ]),
          typeOf("02", "Rekey", [ask("lock_count", "Locks", "number")]),
        ],
      });
    };
    await open();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");
    await pick("jobTypeId", "Car key");
    expect(text()).not.toContain("Locks");
    await press(row("Car"));
    await typeInFloat("customFields.vehicle_make", "Honda");
    await key("Escape");

    await pick("jobTypeId", "Rekey");
    expect([row("Car"), text().includes("Locks")]).toEqual([undefined, true]);
    await pick("jobTypeId", "Car key");
    expect(clean(row("Car"))).toBe("Car Honda");
    await pick("jobTypeId", "Rekey");
    await pressMain();
    expect(JSON.stringify(bodyOf("createJob")?.customFields ?? {})).not.toContain("Honda");
  });

  it("Given the parts one by one, then the button says what is missing next, and then who is asked", async () => {
    await open();
    expect(clean(mainButton())).toBe("Next: phone");
    await type("phone", "7185550142");
    expect(clean(mainButton())).toBe("Next: address");
    await type("address", "412 7th Ave");
    expect(clean(mainButton())).toBe("Next: what is it?");
    await pick("jobTypeId", "Drain cleaning");
    expect(clean(mainButton())).toBe("Ask everyone free");
  });
});

describe("New job in the new look: who goes", () => {
  it("Given the day, then a column for You first and each tech, each with if they are free then", async () => {
    dayWith(
      job(DANI, "Lucy Hale", "08:30", { status: "arrived" }),
      job(MIKE, "Tom Reed", "09:30"),
      job(MIKE, "Alice Wong", "07:00", { status: "done", start: at("08:00") }),
    );
    await open();

    expect(columns()).toEqual(["You", "Dani", "Mike"]);
    expect(clean(column("Mike"))).toContain("Tom Reed");
    expect(lines()).toEqual({ You: "Free", Dani: "Until 9:30 AM", Mike: "Next at 9:30 AM" });
    expect(asked("getCalendar").at(-1)?.input.query).toMatchObject({ from: "2026-12-18", days: 1 });
  });

  it("Given one tech is picked, then the job shows in their column at its time and goes straight to them", async () => {
    await open();
    await fillRest();
    await type("customerName", "Grace Kim");
    await pick("who", "Dani");

    expect(picked("who")).toEqual(["Dani"]);
    expect(landed()).toBe("Grace Kim 9:00 AM");
    expect(clean(mainButton())).toBe("Send to Dani");
    await pressMain();

    expect(writes()).toEqual(["createJob", "assignJob"]);
    expect(asked("assignJob")[0]?.input.body).toMatchObject({ techId: DANI });
  });

  it("Given an empty hour of a day is pressed, then that tech and time are picked; an hour that is over is now", async () => {
    dayWith(job(DANI, "Lucy Hale", "10:30"));
    await open();
    await type("address", "412 7th Ave");
    const hours = column("Dani")?.querySelector("ul")?.parentElement;
    const at44 = (hour: number) =>
      act(async () =>
        hours?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientY: hour * 44 + 5 })),
      );
    await at44(14);
    expect([picked("who"), picked("when")]).toEqual([["Dani"], ["Today, 2:00 PM"]]);
    // Something is missing: only an outline.
    expect(field("who")?.querySelector("[data-picked]")?.className).toContain("border-dashed");

    await at44(7);
    expect(picked("when")).toEqual(["Now"]);
    await press(column("Dani")?.querySelector("li") ?? null);
    expect(picked("when")).toEqual(["Now"]);
    await type("phone", "7185550142");
    await pick("jobTypeId", "Drain cleaning");
    expect(field("who")?.querySelector("[data-picked]")?.className).toContain("border-solid");
  });

  it("Given I'll take it in the column You, when it is pressed, then the job is made and is the owner's, and nobody is asked", async () => {
    await open();
    await fillRest();
    await press(buttonIn(column("You"), "I'll take it"));

    expect(writes()).toEqual(["createJob", "assignJob"]);
    expect(bodyOf("createJob")?.scheduledAt).toBeUndefined();
    expect(asked("assignJob")[0]?.input.body).toMatchObject({ techId: ME });
  });

  it("Given I'll take it with the address missing, then nothing is made and the focus is on the address", async () => {
    await open();
    await type("phone", "7185550142");
    await press(buttonIn(column("You"), "I'll take it"));

    expect(writes()).toEqual([]);
    expect(document.activeElement).toBe(input("address"));
  });

  it("Given two are picked, when an empty hour of one is pressed, then both stay and only the time moves", async () => {
    dayWith();
    await open();
    await pick("who", "Dani");
    await pick("who", "Mike");
    const hours = column("Dani")?.querySelector("ul")?.parentElement;
    await act(async () =>
      hours?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientY: 14 * 44 + 5 })),
    );

    expect([picked("who"), picked("when")]).toEqual([["Dani", "Mike"], ["Today, 2:00 PM"]]);
  });

  it("Given two are picked, when an empty hour of a third is pressed, then the two stay and only the time moves", async () => {
    dayWith();
    api.answers.getBoard = () =>
      ok(
        board({
          techs: [tech(DANI, "Dani Reyes"), tech(MIKE, "Mike Tan"), tech(THIRD, "Lee Fox")],
        }),
      );
    await open();
    await pick("who", "Dani");
    await pick("who", "Mike");
    const hours = column("Lee")?.querySelector("ul")?.parentElement;
    await act(async () =>
      hours?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientY: 14 * 44 + 5 })),
    );

    expect([picked("who"), picked("when")]).toEqual([["Dani", "Mike"], ["Today, 2:00 PM"]]);
    await pick("who", "Lee");
    await fillRest();
    expect(clean(mainButton())).toBe("Ask all 3");
  });

  it("Given no `job.assign`, then there is no Who goes and no Decide later, and the job is only made", async () => {
    await open(OWNER_WITHOUT_ASSIGN);
    await fillRest();

    expect(field("who")).toBeNull();
    expect(text()).not.toMatch(/Who goes|WhatsApp|Outside/);
    expect(button("Decide later")).toBeUndefined();
    await pressMain();
    expect(writes()).toEqual(["createJob"]);
  });

  it("Given the board says a tech is busy while the day has nothing, then they are not free now", async () => {
    api.answers.getBoard = () =>
      ok(
        board({
          techs: [
            tech(DANI, "Dani Reyes", { available: false }),
            tech(MIKE, "Mike Tan", {
              now: { job: boardJob({ status: "arrived" }), start: at("07:00") },
            }),
          ],
        }),
      );
    await open();

    expect(lines()).toEqual({ You: "Free", Dani: "Not taking offers", Mike: "Busy" });
  });

  it("Given it is almost midnight, then who has no job is still free now", async () => {
    vi.setSystemTime(new Date(at("23:30")));
    await open();

    expect(lines()).toEqual({ You: "Free", Dani: "Free", Mike: "Free" });
  });

  it("Given a wide window, then the form and the day are beside each other, and each job has its step's color", async () => {
    dayWith(job(DANI, "Lucy Hale", "08:30", { status: "arrived" }), job(MIKE, "Tom Reed", "10:30"));
    await open();

    const [main, side] = [field("jobTypeId"), field("who")];
    expect(main?.contains(side ?? null)).toBe(false);
    expect(panel()?.className).toContain("m-auto");
    expect(side?.closest("aside")).not.toBeNull();
    const fill = (name: string) => column(name)?.querySelector("li")?.className;
    expect([fill("Dani"), fill("Mike")]).toEqual([
      expect.stringContaining("bg-step-arrived"),
      expect.stringContaining("bg-step-accepted"),
    ]);
  });

  it("Given two names are pressed, then both are asked; pressed again, everyone free is", async () => {
    await open();
    await fillRest();
    expect(clean(mainButton())).toBe("Ask everyone free");
    await pick("who", "Dani");
    await pick("who", "Mike");
    expect(clean(mainButton())).toBe("Ask Dani and Mike");
    await pressMain();

    expect(bodyOf("sendOffers")).toMatchObject({ techIds: [DANI, MIKE] });
  });

  it("Given Decide later, when it is pressed, then the job is made with no tech", async () => {
    await open();
    await fillRest();
    await pressButton("Decide later");

    expect(writes()).toEqual(["createJob"]);
  });

  it("Given two are picked and Decide later or I'll take it fails, then the two are still picked", async () => {
    api.answers.createJob = () => failed("internal_error");
    await open();
    await fillRest();
    await pick("who", "Dani");
    await pick("who", "Mike");
    await pressButton("Decide later");
    expect(picked("who")).toEqual(["Dani", "Mike"]);

    await press(buttonIn(column("You"), "I'll take it"));
    expect(picked("who")).toEqual(["Dani", "Mike"]);
    expect(clean(mainButton())).toBe("Ask Dani and Mike");
  });

  it("Given the job is made and its next step failed, then the team beside it can't be pressed any more", async () => {
    api.answers.sendOffers = () => failed("internal_error");
    await open();
    await fillRest();
    await pressMain();

    expect(writes()).toEqual(["createJob", "sendOffers"]);
    expect(buttonIn(column("You"), "I'll take it")).toBeUndefined();
    expect(panel()?.querySelectorAll('[role="checkbox"]')).toHaveLength(0);
  });

  it("Given Decide later for a customer with an open job, then Create anyway still makes it with no tech", async () => {
    api.answers.createJob = ({ body }) =>
      body?.allowOpenJob ? ok({ job: theJob, customer: null }) : failed("open_job_exists");
    await open();
    await fillRest();
    await pressButton("Decide later");
    await pressButton("Create anyway");

    expect(writes()).toEqual(["createJob", "createJob"]);
  });

  it("Given tomorrow is picked, then the day beside the form is tomorrow, and who is free is for that time", async () => {
    dayWith(job(MIKE, "Tom Reed", "08:00", { start: at("08:00", "2026-12-19") }));
    api.answers.listTechsFreeAt = () => freeAt({ techId: DANI }, { techId: MIKE, isFree: false });
    await open();
    await pick("jobTypeId", "Drain cleaning");
    await pick("when", "Other time");
    await press(float()?.querySelector<HTMLElement>('[data-day="2026-12-19"]'));
    await turn("Hour", "8");
    await settle(100);

    expect(clean(field("who"))).toContain("Who goes? Tomorrow");
    expect(lines()).toEqual({ You: "Free", Dani: "Free", Mike: "Until 9:00 AM" });
  });

  it("Given a busy tech is picked by name, then a warning says so before the send", async () => {
    api.answers.getBoard = () =>
      ok(
        board({
          techs: [
            tech(DANI, "Dani Reyes"),
            tech(MIKE, "Mike Tan", {
              now: { job: boardJob({ status: "arrived" }), start: at("08:30") },
            }),
          ],
        }),
      );
    await open();
    await pick("who", "Mike");

    expect(text()).toContain("Mike is busy now");
  });

  it("Given nobody is free, when the button is pressed, then the focus goes to who goes, beside the form", async () => {
    const busy = { now: { job: boardJob({ status: "arrived" }), start: at("08:30") } };
    api.answers.getBoard = () =>
      ok(board({ techs: [tech(DANI, "Dani Reyes", busy), tech(MIKE, "Mike Tan", busy)] }));
    await open();
    await fillRest();
    expect(clean(mainButton())).toBe("Next: who goes?");
    await pressMain();

    expect(field("who")?.contains(document.activeElement)).toBe(true);
  });

  it("Given a business with no techs, then there is no day, and the job is the owner's", async () => {
    api.answers.getBoard = () => ok(board({ techs: [tech(ME, "Sam Carter")] }));
    await open();
    await fillRest();

    expect(field("who")).toBeNull();
    expect(text()).not.toContain("Who goes");
    expect(button("Decide later")).toBeUndefined();
    expect(clean(mainButton())).toBe("Take it myself");
  });

  it("Given a day that can't be read, then who goes is a list, as in today's form", async () => {
    api.answers.getCalendar = () => failed("internal_error");
    await open();
    expect(clean(field("who"))).toContain("Who gets it");
    expect(columns()).toEqual([]);
    expect(button("Decide later")).toBeDefined();
  });

  it("Given a window with no room for the day, then who goes is a list in the form", async () => {
    stubWindowWidth(800);
    await open();

    expect(clean(field("who"))).toContain("Who gets it");
    expect(columns()).toEqual([]);
  });

  it("Given the day is loading, then it says so and the job can still be sent", async () => {
    api.answers.getCalendar = (input) => (asked("getCalendar").length > 1 ? never() : usual(input));
    const usual = defaults().getCalendar as (input: unknown) => ReturnType<typeof ok>;
    await open();
    await fillRest();

    expect(text()).toContain("Loading the day…");
    await pressMain();
    expect(writes()).toEqual(["createJob", "sendOffers"]);
  });
});

describe("New job in the new look: closing it", () => {
  const close = () => pressButton("Cancel");
  const said = () => clean(document.body);
  const pageButton = (name: string) =>
    press([...document.querySelectorAll("button")].find((one) => clean(one) === name) ?? null);

  it("Given something was typed, when it closes, then the next one opens empty, and Undo brings it back", async () => {
    await open();
    await fillRest();
    await close();
    await settle(100);
    expect(said()).toContain("New job closed");

    await pageButton("New job");
    expect(shownIn("phone")).toBe("");
    expect(picked("jobTypeId")).toEqual([]);
    await fillRest();
    await press(row("Note and more"));
    await typeInFloat("notes", "Dog in the yard");
    await typeInFloat("aptNote", "4B");
    await typeInFloat("customerEmail", "maria@example.com");
    await key("Escape");
    await type("price", "180");
    await pick("who", "Dani");
    await close();
    await settle(100);
    await pageButton("Undo");

    expect(shownIn("price")).toContain("180");
    expect(picked("who")).toEqual(["Dani"]);
    for (const one of ["Dog in the yard", "4B", "maria@example.com"]) {
      expect(clean(row("Note and more"))).toContain(one);
    }

    expect(shownIn("address")).toBe("412 7th Ave");
    expect(shownIn("phone")).toBe("718-555-0142");
    expect(picked("jobTypeId")).toEqual(["Drain cleaning"]);
  });

  it("Given nothing was typed, then it closes with no message, also from a slot, whose time doesn't stay", async () => {
    await render({ [A]: OWNER }, <Opener />);
    await press(document.querySelector<HTMLElement>("[data-from-slot]"));
    await close();
    await settle(100);
    expect(said()).not.toContain("New job closed");

    await pageButton("New job");
    expect(picked("when")).toEqual(["Now"]);
  });

  it("Given the job was for the person's second business, when Undo is pressed, then it is back there", async () => {
    await render({ [A]: OWNER, [B]: OWNER }, <Opener businessId={B} />);
    await press(document.querySelector<HTMLElement>("[data-from-slot]"));
    await type("phone", "7185550142");
    await close();
    await settle(100);
    await pageButton("Undo");

    expect(shownIn("phone")).toBe("718-555-0142");
    expect(picked("when")).toEqual(["Today, 2:00 PM"]);
    expect(said()).not.toContain("New job closed");
  });

  it("Given a draft a reload of the page left, when a slot opens it, then only the time and the tech are filled in", async () => {
    keepDraft({});
    await render({ [A]: OWNER }, <Opener />);
    await press(document.querySelector<HTMLElement>("[data-from-slot]"));

    expect(shownIn("phone")).toBe("");
    expect(picked("when")).toEqual(["Today, 2:00 PM"]);
  });
});

describe("New job in the new look: a customer with a job", () => {
  it("Given a known customer has one that is not over, then it says when, with the way there", async () => {
    api.answers.lookupCustomer = () => ok({ customer: maria });
    api.answers.searchJobs = () =>
      ok({
        items: [
          {
            id: theJob.id,
            businessId: A,
            number: 1002,
            status: "accepted",
            urgent: false,
            jobType: { name: "Rekey", icon: "key" },
            customerId: maria.id,
            customerName: "Maria Lopez",
            address: "412 7th Ave",
            techId: null,
            techName: null,
            start: at("13:45"),
            closedAt: null,
            amountCents: null,
            paymentMethod: null,

            unpaidInvoice: null,
            notPaid: null,
            quotedPriceCents: null,
            notes: null,
          },
        ],
        totals: [],
        nextCursor: null,
      });
    await open();
    await type("phone", "7185550142");
    await settle(100);

    expect(text()).toContain("Maria already has a job today at 1:45 PM.");
    const link = [...(panel()?.querySelectorAll("a") ?? [])].find(
      (one) => clean(one) === "Open it",
    );
    expect(link?.getAttribute("href")).toContain(theJob.id);
  });

  it("Given a name is typed and Enter pressed, then it is a new customer: the first line", async () => {
    api.answers.searchCustomers = () =>
      ok({
        items: [found(maria.id, "Maria Lopez", maria.phone, "412 7th Ave")],
        nextCursor: null,
        total: 1,
      });
    await open();
    await focusOn("customerName");
    await type("customerName", "Mar");
    await settle(100);
    expect(options()[0]).toBe("New customer, Mar");
    await key("Enter");

    expect(shownIn("customerName")).toBe("Mar");
  });
});

describe("New job in the new look: what stays", () => {
  it("Given a kept draft with a time, then it opens on it, and who is free is for that time", async () => {
    keepDraft({ when: "scheduled", scheduledAt: at("13:30") });
    await open();

    expect(picked("when")).toEqual(["Today, 1:30 PM"]);
    expect(shownIn("phone")).toBe("718-555-0142");
    expect(lines()).toEqual({ You: "Free", Dani: "Free", Mike: "Free" });
  });

  it("Given a busy tech and Assign anyway, then it is asked as in today's form", async () => {
    api.answers.assignJob = ({ body }) =>
      body?.allowOverlap ? ok({ job: theJob, techNotified: true }) : failed("tech_busy");
    await open();
    await fillRest();
    await pick("who", "Mike");
    await pressMain();

    const check = document.querySelector('[role="alertdialog"]');
    expect(clean(check)).toContain("Mike");
  });

  it("Given a customer with an open job, then it warns and Create anyway sends the same job", async () => {
    api.answers.createJob = ({ body }) =>
      body?.allowOpenJob ? ok({ job: theJob, customer: null }) : failed("open_job_exists");
    await open();
    await fillRest();
    await pressMain();
    expect(text()).toContain("already has an open job");
    await pressButton("Create anyway");

    const ids = asked("createJob").map(({ input }) => input.body?.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it.each([
    ["service_unavailable", "No connection. Your draft is saved; try again soon."],
    ["internal_error", "We couldn't create the job"],
  ])("Given the send fails (%s), then it says so and the draft stays", async (code, words) => {
    api.answers.createJob = () => failed(code);
    await open();
    await fillRest();
    await pressMain();

    expect(text()).toContain(words);
    expect(shownIn("address")).toBe("412 7th Ave");
  });

  it("Given a page opens it for a slot, then the tech and the time are picked", async () => {
    await render({ [A]: OWNER }, <Opener />);
    await press(document.querySelector<HTMLElement>("[data-from-slot]"));

    expect(picked("when")).toEqual(["Today, 2:00 PM"]);
    expect([picked("who"), landed()]).toEqual([["Mike"], "New job 2:00 PM"]);
  });
});
