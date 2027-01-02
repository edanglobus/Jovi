// Spec: agent-os/specs/2026-12-28-1400-servlex-look (New job on the web, B908): the form beside the team's day, on
// the real shell. What is sent for each choice is today's form (who-gets-it.dom.test.tsx, new-job-slot.dom.test.tsx).
// Now is 9:00 AM, Friday Dec 18 2026, Chicago.
import type { CalendarJob } from "@jovi/shared";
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
const spots = () =>
  [...(field("who")?.querySelectorAll<HTMLElement>("button:not([role])") ?? [])].map((one) =>
    one.getAttribute("aria-label"),
  );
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

    expect(clean(field("latest"))).toBe("LatelyMaria Lopez");
    await pick("latest", "Maria Lopez");
    expect(clean(field("customer"))).toContain("Maria Lopez 718-555-0142");
    expect(field("latest")).toBeNull();
  });

  it("Given a name is typed, then who fits it shows with the typed part marked; a pick fills the card, and Change opens its fields", async () => {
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

    expect(clean(field("customer"))).toContain("Maria Lopez 718-555-0142");
    expect(clean(field("customer"))).toContain("412 7th Ave, Brooklyn 11215");
    expect(input("phone")).toBeNull();

    await pressButton("Change the customer");
    expect(shownIn("address")).toBe("412 7th Ave, Brooklyn 11215");
    expect(shownIn("customerName")).toBe("Maria Lopez");
    await pressButton("Someone else");
    expect(["phone", "customerName", "address"].map(shownIn)).toEqual(["", "", ""]);
    expect(document.activeElement).toBe(input("phone"));
  });

  it("Given a known customer with a note, when Change and another number are typed, then nothing of the first one is left", async () => {
    api.answers.lookupCustomer = (input) =>
      ok({ customer: JSON.stringify(input).includes("7185550142") ? maria : null });
    await open();
    await type("phone", "7185550142");
    await settle(100);
    await pressButton("Note");
    await type("notes", "Gate code 4411");

    await pressButton("Change the customer");
    await type("phone", "512-201-9999");
    await settle(100);

    expect(shownIn("phone")).toBe("512-201-9999");
    expect([shownIn("address"), shownIn("customerName")]).toEqual(["", ""]);
    expect(document.querySelector<HTMLTextAreaElement>('[name="notes"]')?.value).toBe("");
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
    expect(clean(field("customer"))).toContain("Maria Lopez 718-555-0142");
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
    expect(button("Someone else")).toBeUndefined();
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
});

describe("New job in the new look: when, what and how much", () => {
  it("Given When, then the usual times are one press; Now takes the time back", async () => {
    await open();
    const choices = [...(field("when")?.querySelectorAll('[role="radio"]') ?? [])].map(clean);
    expect(choices).toEqual(["Now", "Today, 4:00 PM", "Tomorrow, 8:00 AM", "Other time"]);
    expect(picked("when")).toEqual(["Now"]);
    await fillRest();
    await pick("when", "Tomorrow");
    await pressButton("Decide who later");
    await pressMain();

    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: at("08:00", "2026-12-19") });
  });

  it("Given it is after 4 PM, then today is not offered", async () => {
    vi.setSystemTime(new Date(at("16:30")));
    await open();

    expect(clean(field("when"))).not.toContain("4:00 PM");
  });

  it("Given Other time, then a day and a time are asked, and a send without them says so", async () => {
    dayWith();
    await open();
    await fillRest();
    await pick("when", "Other time");
    expect(shownIn("day")).toBe("2026-12-18");
    await pressMain();
    expect(clean(field("when"))).toContain("Pick a time");
    expect(writes()).toEqual([]);

    await type("day", "2026-12-21");
    expect(clean(field("who"))).toContain("Who goes? Mon, Dec 21");
    expect(spots()[0]).toBe("Dani, free at 8:00 AM");
    await type("time", "13:30");
    expect(picked("when")).toEqual(["Other time"]);
    await pressMain();
    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: at("13:30", "2026-12-21") });
  });

  it("Given Price, Note or More is pressed, then it opens in its place with the focus in it, and what is typed stays; the usual price is said", async () => {
    await open();
    await pick("jobTypeId", "AC service call");

    expect([input("price"), field("notes"), input("tax")]).toEqual([null, null, null]);
    await pressButton("Price");
    expect(document.activeElement).toBe(input("price"));
    expect(clean(field("quotedPriceCents"))).toContain("Usually $120 to $220");
    expect(button("Price")).toBeUndefined();
    await type("price", "150");
    await pressButton("Note");
    expect(document.activeElement?.getAttribute("name")).toBe("notes");
    await pressButton("More");
    expect(input("tax")).not.toBeNull();
    expect(shownIn("price")).toBe("150");
  });

  it("Given a job type, a name or a time, then a line over the button says the job back, and the button says what is missing", async () => {
    await open();
    const line = () => clean(panel()?.querySelector("footer [role='status'] + p"));
    expect(line()).toBe("A job for now. Fill it in any order.");
    expect(clean(mainButton())).toBe("Next: phone");
    await type("phone", "7185550142");
    await type("customerName", "Grace Kim");
    expect(clean(mainButton())).toBe("Next: address");
    await type("address", "412 7th Ave");
    expect(clean(mainButton())).toBe("Next: what is it?");
    await pick("jobTypeId", "Drain cleaning");
    await pick("when", "Tomorrow");
    expect(line()).toBe("Drain cleaning, Grace Kim, tomorrow, 8:00 AM");
  });
});

describe("New job in the new look: who goes", () => {
  it("Given the day, then a column for each tech and You last, each with the first time they are free", async () => {
    dayWith(
      job(DANI, "Lucy Hale", "08:30", { status: "arrived" }),
      job(MIKE, "Tom Reed", "09:30"),
      job(MIKE, "Alice Wong", "07:00", { status: "done", start: at("08:00") }),
    );
    await open();

    expect(columns()).toEqual(["Dani", "Mike", "You"]);
    expect(clean(column("Mike"))).toContain("Tom Reed");
    expect(spots()).toEqual(["Dani, free at 9:30 AM", "Mike, free at 10:30 AM", "You, free now"]);
    expect(asked("getCalendar").at(-1)?.input.query).toMatchObject({ from: "2026-12-18", days: 1 });
  });

  it("Given a free spot is pressed, then that tech and time are picked, the job shows there, and the others' spots stay", async () => {
    dayWith(job(DANI, "Lucy Hale", "08:30", { status: "arrived" }));
    await open();
    await fillRest();
    await type("customerName", "Grace Kim");
    await press(button("Dani, free at 9:30 AM"));

    expect(picked("who")).toEqual(["Dani"]);
    expect(landed()).toBe("Grace Kim Drain cleaning");
    expect(picked("when")).toEqual(["Today, 9:30 AM"]);
    expect(spots()).toEqual(["Mike, free now", "You, free now"]);
    expect(clean(mainButton())).toBe("Send to Dani");
    expect(text()).toContain("Goes straight to Dani");
    await pressMain();

    expect(writes()).toEqual(["createJob", "assignJob"]);
    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: at("09:30") });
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

  it("Given Free now is pressed, then the job stays for now; You takes it", async () => {
    await open();
    await fillRest();
    await press(button("Mike, free now"));
    expect([picked("when"), picked("who"), landed()]).toEqual([
      ["Now"],
      ["Mike"],
      "New job Drain cleaning",
    ]);

    await press(button("You, free now"));
    expect(picked("who")).toEqual(["You"]);
    await pressMain();
    expect(bodyOf("createJob")?.scheduledAt).toBeUndefined();
    expect(asked("assignJob")[0]?.input.body).toMatchObject({ techId: ME });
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

    expect(spots()).toEqual(["Mike, free at 9:15 AM", "You, free now"]);
    expect(clean(column("Dani"))).toContain("Not taking offers");
  });

  it("Given a later spot is pressed, then a tech the board says is busy is still not free now", async () => {
    dayWith(job(DANI, "Lucy Hale", "08:30", { status: "arrived" }));
    api.answers.getBoard = () =>
      ok(
        board({
          techs: [
            tech(DANI, "Dani Reyes"),
            tech(MIKE, "Mike Tan", {
              now: { job: boardJob({ status: "arrived" }), start: at("07:00") },
            }),
          ],
        }),
      );
    await open();
    await press(button("Dani, free at 9:30 AM"));

    expect(spots()).toEqual(["Mike, free at 9:15 AM", "You, free now"]);
  });

  it("Given it is almost midnight, then who has no job is still free now", async () => {
    vi.setSystemTime(new Date(at("23:30")));
    await open();

    expect(spots()).toEqual(["Dani, free now", "Mike, free now", "You, free now"]);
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
    expect(text()).toContain("Press a time, or names to ask several.");
    expect(clean(mainButton())).toBe("Send to 2 free techs");
    await pick("who", "Dani");
    await pick("who", "Mike");
    expect(clean(mainButton())).toBe("Send to Dani and Mike");
    expect(text()).toContain("First to accept takes it");
    await pressMain();

    expect(bodyOf("sendOffers")).toMatchObject({ techIds: [DANI, MIKE] });
  });

  it("Given Decide who later, then the job waits with no tech; a second press takes it back", async () => {
    await open();
    await fillRest();
    await pressButton("Decide who later");
    expect(clean(mainButton())).toBe("Create job");
    expect(text()).toContain("Stays under Needs a tech");
    await pressButton("Choose who goes now");
    expect(clean(mainButton())).toBe("Send to 2 free techs");
    await pressButton("Decide who later");
    await pressMain();

    expect(writes()).toEqual(["createJob"]);
  });

  it("Given tomorrow is picked, then the day beside the form is tomorrow, and spots start from that time", async () => {
    dayWith(job(MIKE, "Tom Reed", "08:00", { start: at("08:00", "2026-12-19") }));
    api.answers.listTechsFreeAt = () => freeAt({ techId: DANI }, { techId: MIKE, isFree: false });
    await open();
    await pick("jobTypeId", "Drain cleaning");
    await pick("when", "Tomorrow");
    await settle(100);

    expect(clean(field("who"))).toContain("Who goes? Tomorrow");
    expect(spots()).toEqual([
      "Dani, free at 8:00 AM",
      "Mike, free at 9:00 AM",
      "You, free at 8:00 AM",
    ]);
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
    expect(button("Decide who later")).toBeUndefined();
    expect(clean(mainButton())).toBe("Take it myself");
  });

  it("Given a day that can't be read, then who goes is a list, as in today's form", async () => {
    api.answers.getCalendar = () => failed("internal_error");
    await open();
    expect(clean(field("who"))).toContain("Who gets it");
    expect(columns()).toEqual([]);
    expect(button("Decide who later")).toBeDefined();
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
    await close();
    await settle(100);
    await pageButton("Undo");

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
  it("Given a kept draft with a time, then it opens on it, and its spots are from that time", async () => {
    keepDraft({ when: "scheduled", scheduledAt: at("13:30") });
    await open();

    expect(picked("when")).toEqual(["Today, 1:30 PM"]);
    expect(shownIn("phone")).toBe("718-555-0142");
    expect(spots()).toEqual([
      "Dani, free at 1:30 PM",
      "Mike, free at 1:30 PM",
      "You, free at 1:30 PM",
    ]);
  });

  it("Given a busy tech and Assign anyway, then it is asked as in today's form", async () => {
    api.answers.assignJob = ({ body }) =>
      body?.allowOverlap ? ok({ job: theJob, techNotified: true }) : failed("tech_busy");
    await open();
    await fillRest();
    await press(button("Mike, free now"));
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
    expect([picked("who"), landed()]).toEqual([["Mike"], "New job"]);
  });
});
