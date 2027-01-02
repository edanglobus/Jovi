// The web Jobs page in the new look (B910): the whole page with its hooks in happy-dom; the API and the signed
// in person are fakes (test/jobs-page.fake.tsx). 2:10 PM on Tuesday 2026-12-22 in Chicago.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Jobs on the web)

import type { JobsTableRow } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  CARLOS,
  DANI,
  detailsOf,
  dialog,
  doneJob,
  failed,
  fortyJobs,
  freeTechs,
  grace,
  job,
  kevin,
  linda,
  MIKE,
  named,
  never,
  ok,
  open,
  openOnce,
  page,
  press,
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
  tech,
  techsAnswer,
  unpaidGrace,
  words,
} from "../../../test/jobs-page.fake";
import { pictureOf } from "../../../test/object-picture";
import { Messages } from "../ui";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

const PHONES = ["job.view_all", "customer.view", "job.assign", "team.manage", "job.close"];
const list = () => document.querySelector<HTMLElement>(".jobs-days") as HTMLElement;
const titles = () => [...list().querySelectorAll("h2")].map((one) => words(one.parentElement));
const lineOf = (name: string) => {
  const line = [...list().querySelectorAll<HTMLElement>("li")].find((one) =>
    words(one).includes(name),
  );
  if (!line) throw new Error(`no line of ${name}`);
  return line;
};
const parts = (name: string) =>
  [...lineOf(name).children]
    .filter((one) => !one.hasAttribute("data-box") && !one.hasAttribute("data-more"))
    .map((one) => words(one));
const pill = (name: string) => {
  const one = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find(
    (radio) => words(radio) === name,
  );
  if (!one) throw new Error(`no pill ${name}`);
  return one;
};
const pills = () => [...document.querySelectorAll('[role="radio"]')].map(words);
const pickedPill = () => words(document.querySelector('[role="radio"][aria-checked="true"]'));
const names = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
const right = async (on: Element, pointerType = "mouse") => {
  const init = { bubbles: true, cancelable: true, button: 2, pointerType };
  const event = new PointerEvent("contextmenu", init);
  await act(async () => {
    on.dispatchEvent(event);
  });
  await settle();
  return event;
};

const pick = async (name: string) => {
  const one = names().find((item) => words(item).includes(name));
  if (!one) throw new Error(`no name ${name}`);
  await press(one);
};

beforeAll(() => openOnce(<JobsPage />));
beforeEach(() => {
  setUp();
  look.setting = "on";
  auth.businesses = { [A]: PHONES };
  api.answers.getFreeTechs = freeTechs;
  api.table = () =>
    page([
      kevin(),
      linda(),
      grace(),
      doneJob(),
      job(),
      job({ customerName: "Eva Lind", start: "2026-12-23T23:15:00.000Z" }),
    ]);
});

/** One accepted job of Carlos in the list; the API's job is `now` by the time a name is picked. */
async function openWithJobNow(now: Partial<JobsTableRow>, listed: Partial<JobsTableRow> = {}) {
  const seen = job({ techId: CARLOS, techName: "Carlos Mendez", ...listed });
  api.table = () => page([seen]);
  api.answers.getJobDetail = detailsOf([{ ...seen, ...now }]);
  api.answers.takeBackJob = () => ok({ job: {} });
  await open(<JobsPage />);
  await press(named(lineOf("Omar Haddad"), "Carlos. Change the tech of Omar Haddad"));
  await pick("Dani");
}
afterEach(tearDown);

describe("Jobs in the new look", () => {
  it("Given jobs of many days, then they stand by day with their numbers, and each line has its time, customer, work, tech, step, price and money", async () => {
    await open(<JobsPage />);

    expect(titles()).toEqual(["Needs you1 job", "Today4 jobs", "Tomorrow1 job"]);
    expect(parts("Linda Park")).toEqual([
      "1:30 PM",
      "Linda Park",
      "Smart lock install, 410 Lake Ave",
      "CMCarlos",
      "40 min late",
      "$320",
      "",
    ]);
    expect(parts("Kevin Brooks").slice(3, 5)).toEqual(["Assign", "Needs a tech"]);
    expect(parts("James Carter").slice(4)).toEqual(["Done", "$240", "Paid, cash"]);
    expect(shown()).not.toContain("What needs you first, then day by day.");
  });

  it("Given a line's customer is pressed, then the job opens beside the list and its line is marked", async () => {
    await open(<JobsPage />);

    await press(named(lineOf("Omar Haddad"), "Omar Haddad"));

    expect(dialog() ?? document.querySelector('[role="region"]')).not.toBeNull();
    expect(lineOf("Omar Haddad").querySelector('[aria-current="true"]')).not.toBeNull();
  });

  it("Given the line itself is pressed, then the job opens too, but not by a press on its tech or in the list of techs", async () => {
    await open(<JobsPage />);
    const isOpen = () => lineOf("Omar Haddad").querySelector('[aria-current="true"]') !== null;

    await press(named(lineOf("Omar Haddad"), "Dani. Change the tech of Omar Haddad"));
    await press(document.querySelector<HTMLElement>('[role="menu"]'));
    expect(isOpen()).toBe(false);

    await press(lineOf("Omar Haddad"));
    expect(isOpen()).toBe(true);
  });

  // The whole window on the web (B952).
  it("Given a day's title is pressed, then its jobs go and their count stays; pressed again they are back", async () => {
    await open(<JobsPage />);
    const today = () => named(document, "Today");

    await press(today());
    expect(today()?.getAttribute("aria-expanded")).toBe("false");
    expect(titles()).toEqual(["Needs you1 job", "Today4 jobs", "Tomorrow1 job"]);
    expect(shown()).not.toContain("James Carter");

    await press(today());
    expect(shown()).toContain("James Carter");
  });

  it("Given the list, then its views, search and Filters are in the page's top", async () => {
    await open(<JobsPage />);

    const top = document.querySelector("h1")?.closest("header");
    expect(top?.querySelector('input[type="search"]')).not.toBeNull();
    expect(top?.textContent).toContain("Not paid");
    expect(top?.textContent).toContain("Filters");
  });

  it("Given All, To do, Done or Not paid is pressed, then the list is asked for that", async () => {
    await open(<JobsPage />);
    expect(pills()).toEqual(["All", "To do", "Done", "Not paid"]);

    await press(pill("To do"));
    expect(api.asked.at(-1)?.statuses).toEqual([
      "new",
      "offered",
      "accepted",
      "on_the_way",
      "arrived",
    ]);
    await press(pill("Done"));
    expect(api.asked.at(-1)?.statuses).toEqual(["done"]);
    // The pill says it, so no chip repeats it.
    expect(named(document, "Remove Done")).toBeFalsy();
    await press(pill("Not paid"));
    expect(api.asked.at(-1)).toMatchObject({ unpaid: true });
    expect(api.asked.at(-1)).not.toHaveProperty("statuses");
    await press(pill("All"));
    expect(api.asked.at(-1)).not.toHaveProperty("unpaid");
  });

  it("Given the person does jobs too and has techs, then Mine asks for their own, which say Owned by you", async () => {
    auth.userId = DANI;
    await open(<JobsPage />);

    expect(parts("Omar Haddad")[3]).toBe("DROwned by you");
    await press(pill("Mine"));

    expect(api.asked.at(-1)?.techIds).toEqual([DANI]);
    expect(pickedPill()).toBe("Mine");
  });

  it("Given Canceled is picked in Filters, then a pill names it, and All leaves it", async () => {
    await open(<JobsPage />);
    await press(named(document, "Filters"));
    await press(named(dialog() as HTMLElement, "Canceled"));

    expect(pickedPill()).toBe("Canceled");
    await press(pill("All"));
    expect(pills()).not.toContain("Canceled");
  });

  it("Given a pill and a filter are on, when the filter's chip is removed, then the pill stays", async () => {
    auth.userId = DANI;
    await open(<JobsPage />);
    for (const [name, kept] of [
      ["To do", { statuses: ["new", "offered", "accepted", "on_the_way", "arrived"] }],
      ["Mine", { techIds: [DANI] }],
    ] as const) {
      await press(pill(name));
      await press(named(document, "Filters"));
      await press(named(dialog() as HTMLElement, "This week"));
      await press(named(document, "Filters"));
      expect(api.asked.at(-1)).toHaveProperty("from");
      await press(named(document, "Remove This week"));

      expect(pickedPill()).toBe(name);
      expect(api.asked.at(-1)).toMatchObject(kept);
      expect(api.asked.at(-1)).not.toHaveProperty("from");
    }
  });

  it("Given Pick days, then two presses ask for those days, and the chip and the panel say them", async () => {
    await open(<JobsPage />);
    await press(named(document, "Filters"));
    await press(named(dialog() as HTMLElement, "Pick days"));
    expect(api.asked.at(-1)).not.toHaveProperty("from");

    await press(named(document, "Sunday, December 20, 2026"));
    await press(named(document, "Monday, December 14, 2026"));

    expect(api.asked.at(-1)).toMatchObject({
      from: "2026-12-14T06:00:00.000Z",
      to: "2026-12-21T06:00:00.000Z",
    });
    expect(words(dialog())).toContain("December 14 to 20, 7 days");
    expect(named(document, "Remove Dec 14 to 20")).toBeDefined();

    await press(named(dialog() as HTMLElement, "Any time"));
    expect(api.asked.at(-1)).not.toHaveProperty("from");
  });

  it("Given Needs you or In progress is picked in Filters, then a pill names it", async () => {
    await open(<JobsPage />);
    for (const name of ["Needs you", "In progress"]) {
      await press(named(document, "Filters"));
      await press(named(dialog() as HTMLElement, name));
      await press(named(document, "Filters"));
      expect(pickedPill()).toBe(name);
    }
    expect(api.asked.at(-1)?.statuses).toEqual(["on_the_way", "arrived"]);
  });

  it("Given Not paid, then each line has Mark paid, which asks first; elsewhere it says Invoice sent", async () => {
    api.table = () => page([unpaidGrace()]);
    await open(<JobsPage />);
    expect(parts("Grace Kim").at(-1)).toBe("Invoice sent");

    await press(pill("Not paid"));
    await press(named(lineOf("Grace Kim"), "Mark paid for Grace Kim"));

    expect(document.querySelector('[role="alertdialog"], [role="dialog"]')).not.toBeNull();
    expect(sentTo("markInvoicePaid")).toHaveLength(0);
  });

  it("Given more jobs than one page, then Show older jobs brings them and the foot says how many are here", async () => {
    api.table = fortyJobs();
    await open(<JobsPage />);
    expect(titles()).toEqual(["Today40 jobs"]);
    expect(shown()).toContain("25 of 40 jobs, $6,000 paid");

    await press(named(document, "Show older jobs"));

    expect(list().querySelectorAll("li")).toHaveLength(40);
    expect(named(document, "Show older jobs")).toBeFalsy();
    expect(words(document.querySelector(".jobs-foot"))).toMatch(/^40 jobs, \$/);
    expect(shown()).not.toContain("of 40 jobs");
  });
});

describe("Jobs in the new look: giving a job", () => {
  beforeEach(() => {
    // The API's job is as the list last showed it, unless a test says otherwise.
    api.answers.getJobDetail = (input) => detailsOf(api.rows)(input);
  });

  it("Given a job with no tech, when a name is picked in its line, then it is sent once and the list is read again", async () => {
    api.answers.assignJob = () => ok({ job: {}, techNotified: true });
    await open(<JobsPage />);
    const before = api.asked.length;

    await press(named(lineOf("Kevin Brooks"), "Assign Kevin Brooks"));
    await pick("Dani");

    expect(sentTo("assignJob").map(({ input }) => input.body)).toEqual([
      { businessId: A, techId: DANI },
    ]);
    expect(api.asked.length).toBeGreaterThan(before);
  });

  it("Given a tech who is on the way, when another name is picked, then it asks first and Move it moves the job", async () => {
    api.answers.takeBackJob = () => ok({ job: {} });
    await open(<JobsPage />);

    await press(named(lineOf("Linda Park"), "Carlos. Change the tech of Linda Park"));
    await pick("Dani");
    expect(shown()).toContain("Carlos Mendez is on the way");
    expect(sentTo("takeBackJob")).toHaveLength(0);
    await press(named(document, "Move it"));

    expect(sentTo("takeBackJob").map(({ input }) => input.body)).toEqual([
      { businessId: A, techId: DANI, allowOverlap: false },
    ]);
  });

  it("Given the tech left for the job after the list was read, when another name is picked, then it asks first and Move it moves the job", async () => {
    await openWithJobNow({ status: "on_the_way" });
    expect(shown()).toContain("Carlos Mendez is on the way");
    expect(sentTo("takeBackJob")).toHaveLength(0);

    await press(named(document, "Move it"));

    expect(sentTo("takeBackJob").map(({ input }) => input.body)).toEqual([
      { businessId: A, techId: DANI, allowOverlap: false },
    ]);
  });

  it.each([
    ["before the list was read", { status: "arrived" }, {}],
    ["after it", {}, { status: "arrived" }],
  ] as const)(
    "Given the tech got there %s, when another name is picked, then it asks first and Move it moves the job",
    async (_when, seen, now) => {
      await openWithJobNow({ ...seen, ...now }, seen);
      expect(shown()).toContain("Carlos Mendez is already there");
      expect(sentTo("takeBackJob")).toHaveLength(0);

      await press(named(document, "Move it"));

      expect(sentTo("takeBackJob").map(({ input }) => input.body)).toEqual([
        { businessId: A, techId: DANI, allowOverlap: false },
      ]);
    },
  );

  it.each([
    ["another tech has the job", { techId: MIKE, techName: "Mike Tan" }],
    ["the job was closed", { status: "done" }],
  ] as const)(
    "Given %s by now, when another name is picked, then nothing is sent, it says so and the list is read again",
    async (_when, now) => {
      await openWithJobNow(now);

      expect(sentTo("takeBackJob")).toHaveLength(0);
      expect(shown()).toContain("Couldn't change the tech of");
      expect(api.asked.length).toBeGreaterThan(1);
    },
  );

  it("Given the picked tech has another job then, then the busy question comes first: another tech, a free one, or anyway", async () => {
    api.answers.takeBackJob = ({ body }) =>
      body?.techId === DANI && !body.allowOverlap ? failed("tech_busy") : ok({ job: {} });
    api.answers.getFreeTechs = () =>
      ok({
        jobId: A,
        timeZone: "America/Chicago",
        start: "2026-12-22T23:15:00.000Z",
        minutes: 60,
        techs: [
          tech(DANI, "Dani", {
            overlapMinutes: 30,
            clashes: [{ jobId: A, start: "2026-12-22T23:15:00.000Z", minutes: 60 }],
          }),
          tech(MIKE, "Mike"),
        ],
        job: { number: 1001, customerName: null, quotedPriceCents: null, offeredTo: 0 },
      });
    api.table = () => page([job({ techId: CARLOS, techName: "Carlos Mendez" })]);
    await open(<JobsPage />);
    const moves = () => sentTo("takeBackJob").map(({ input }) => input.body);
    const change = async () => {
      await press(named(lineOf("Omar Haddad"), "Carlos. Change the tech of Omar Haddad"));
      await pick("Dani");
    };
    const question = () => document.querySelector<HTMLElement>('[role="alertdialog"]');

    await change();
    expect(words(question())).toContain("Dani");
    expect(moves()).toEqual([{ businessId: A, techId: DANI, allowOverlap: false }]);
    await press(named(question() as HTMLElement, "Pick another tech"));
    expect(question()).toBeNull();
    expect(moves()).toHaveLength(1);

    await change();
    await press(named(question() as HTMLElement, "Mike"));
    expect(moves().at(-1)).toEqual({ businessId: A, techId: MIKE, allowOverlap: false });

    await change();
    await press(named(question() as HTMLElement, "Move to Dani anyway"));
    expect(moves().at(-1)).toEqual({ businessId: A, techId: DANI, allowOverlap: true });
  });

  it("Given a job left the list with its new tech, when Change is pressed in the message, then it opens all the same", async () => {
    auth.userId = DANI;
    const mine = job();
    api.answers.takeBackJob = () => {
      api.table = (body) =>
        page(body.techIds ? [] : [{ ...mine, techId: MIKE, techName: "Mike Tan" }]);
      api.answers.getJobDetail = detailsOf([{ ...mine, techId: MIKE, techName: "Mike Tan" }]);
      return ok({ job: {} });
    };
    api.table = () => page([mine]);
    await open(
      <Messages>
        <JobsPage />
      </Messages>,
    );
    await press(pill("Mine"));
    await press(named(lineOf("Omar Haddad"), "Owned by you. Change the tech of Omar Haddad"));
    await pick("Mike");
    // After the list is read again.
    await vi.waitFor(() => expect(shown()).toContain("Omar Haddad sent to Mike"));

    await press(named(document, "Change"));

    expect(words(dialog()?.querySelector("h2"))).toBe("Omar Haddad");
  });

  it("Given the change fails, then the line is as it was and a sentence says why", async () => {
    api.answers.assignJob = () => failed("illegal_status_change");
    await open(<JobsPage />);

    await press(named(lineOf("Kevin Brooks"), "Assign Kevin Brooks"));
    await pick("Dani");
    await settle();

    expect(parts("Kevin Brooks")[3]).toBe("Assign");
    expect(shown()).toMatch(/Couldn't assign/);
  });

  it("Given someone who may not assign, or a job its tech is at, then the line only says who has it", async () => {
    auth.businesses = { [A]: ["job.view_all", "customer.view"] };
    await open(<JobsPage />);

    const ownButtons = (name: string) =>
      lineOf(name).querySelectorAll(":not([data-more]) > button");
    expect(ownButtons("Kevin Brooks")).toHaveLength(1);
    expect(ownButtons("Omar Haddad")).toHaveLength(1);
    expect(parts("Omar Haddad")[3]).toBe("DRDani");
  });

  it("Given a business of one, then no line has a tech, and Take it takes an open job", async () => {
    auth.userId = CARLOS;
    api.answers.getCalendar = () =>
      ok({
        timeZone: "America/Chicago",
        from: "2026-12-22",
        days: 1,
        techs: [{ id: CARLOS, name: "Carlos Mendez" }],
        jobs: [],
      });
    api.answers.assignJob = () => ok({ job: {} });
    await open(<JobsPage />);

    expect(parts("Linda Park")[3]).toBe("");
    expect(pills()).not.toContain("Mine");
    await press(named(lineOf("Kevin Brooks"), "Take it Kevin Brooks"));
    expect(sentTo("assignJob").at(-1)?.input.body).toEqual({ businessId: A, techId: CARLOS });

    api.answers.assignJob = () => failed("tech_busy");
    api.answers.getFreeTechs = techsAnswer(tech(CARLOS, "Carlos Mendez", { overlapMinutes: 30 }));
    await open(<JobsPage />);
    await press(named(lineOf("Kevin Brooks"), "Take it Kevin Brooks"));
    await settle();
    expect(shown()).toContain("You're busy then");
    expect(shown()).toContain("Take it anyway");
    expect(shown()).toContain("Not now");
    expect(shown()).not.toMatch(/Carlos Mendez is busy|Pick another tech/);
  });
});

// B927: several jobs chosen in the list.
describe("Jobs in the new look: asking several techs", () => {
  const boxes = () => [...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')];
  const item = (name: string) => names().find((one) => words(one).includes(name)) ?? null;
  const ask = async () => {
    await open(
      <Messages>
        <JobsPage />
      </Messages>,
    );
    await press(named(lineOf("Kevin Brooks"), "Assign Kevin Brooks"));
    await pick("Ask several");
  };

  beforeEach(() => {
    api.table = () => page([kevin(), job()]);
    api.answers.sendOffers = (input) =>
      ok({ job: {}, offers: [], skipped: [], askedTechIds: input.body?.techIds });
  });

  it("Given two names are picked, then both are asked at once and one message says how many", async () => {
    await ask();
    expect(boxes()).toHaveLength(2);
    expect(document.activeElement).toBe(boxes()[0]);
    expect(item("Pick who to ask")?.getAttribute("aria-disabled")).toBe("true");

    for (const box of boxes()) await press(box);
    expect(boxes().map((box) => box.getAttribute("aria-checked"))).toEqual(["true", "true"]);
    await pick("Ask 2 techs");

    expect(sentTo("sendOffers")).toHaveLength(1);
    expect(sentTo("sendOffers")[0]?.input.body).toMatchObject({ only: "taking_offers" });
    expect(sentTo("sendOffers")[0]?.input.body?.techIds).toHaveLength(2);
    expect(sentTo("assignJob")).toHaveLength(0);
    await vi.waitFor(() => expect(shown()).toContain("Kevin Brooks: 2 techs asked"));
  });

  it("Given someone took the job meanwhile, then it says that nobody was asked and why", async () => {
    api.answers.sendOffers = () => failed("job_not_open");
    await ask();
    await press(boxes()[0] ?? null);
    await pick("Ask 1 tech");

    await vi.waitFor(() => expect(shown()).toContain("Couldn't send Kevin Brooks."));
  });

  it("Given no answer, another job asked, then the first again, then the first has the same key", async () => {
    const ana = job({ customerName: "Ana Ruiz", techId: null, techName: null, status: "new" });
    const both = [kevin(), ana];
    api.table = () => page(both);
    api.answers.sendOffers = () => failed("service_unavailable");
    await ask();
    const askFirst = async (name: string) => {
      await press(named(lineOf(name), `Assign ${name}`));
      await pick("Ask several");
      await press(boxes()[0] ?? null);
      await pick("Ask 1 tech");
      await settle();
    };
    await press(boxes()[0] ?? null);
    await pick("Ask 1 tech");
    await settle();
    await askFirst("Ana Ruiz");
    await askFirst("Kevin Brooks");

    const [first, other, again] = sentTo("sendOffers").map(({ input }) => input.idempotencyKey);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  it("Given the API asked none of them, then it doesn't say that it worked", async () => {
    api.answers.sendOffers = () => ok({ job: {}, offers: [], skipped: [], askedTechIds: [] });
    await ask();
    await press(boxes()[0] ?? null);
    await pick("Ask 1 tech");

    await vi.waitFor(() => expect(shown()).toContain("Kevin Brooks: nobody was asked."));
  });

  it("Given a job that has its tech, then its list has no Ask several", async () => {
    await open(<JobsPage />);
    await right(lineOf("Omar Haddad"));
    await pick("Change tech");
    await vi.waitFor(() => expect(names().map(words).join(" ")).toContain("Mike"));

    expect(item("Ask several")).toBeNull();
  });
});

describe("Jobs in the new look: the right button of the mouse", () => {
  const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
  const labels = () => [...(menu()?.querySelectorAll('[role="menuitem"]') ?? [])].map(words);
  const question = () => document.querySelector<HTMLElement>('[role="alertdialog"]');

  beforeEach(() => {
    auth.businesses = { [A]: [...PHONES, "job.cancel"] };
    api.table = () => page([kevin(), doneJob(), job()]);
    api.answers.cancelJob = () => ok({ job: {}, techNotified: true });
  });

  it("Given an open job, then its menu holds what its line can do, and Cancel stands last", async () => {
    await open(<JobsPage />);
    const event = await right(lineOf("Kevin Brooks"));

    expect(event.defaultPrevented).toBe(true);
    expect(labels()).toEqual(["Open", "Assign", "Copy the address", "Choose", "Cancel this job"]);
  });

  it("Given a done job, then nothing in its menu changes it", async () => {
    await open(<JobsPage />);
    await right(lineOf("James Carter"));

    expect(labels()).not.toContain("Cancel this job");
    expect(labels()).not.toContain("Choose");
    expect(labels()).not.toContain("Change tech");
  });

  it("Given the three dots of a line, then they have the same menu, without Choose, and the job stays shut; Keep it gives the keyboard back to them", async () => {
    await open(<JobsPage />);
    const dots = () => named(lineOf("Kevin Brooks"), "What to do with Kevin Brooks");
    expect(dots()?.parentElement).toBe(lineOf("Kevin Brooks").firstElementChild);
    await press(dots());

    expect(labels()).toEqual(["Open", "Assign", "Copy the address", "Cancel this job"]);
    expect(dialog()).toBeNull();
    await pick("Cancel this job");
    expect(words(question())).toContain("Cancel 1 job?");
    await press(named(question() as HTMLElement, "Keep it"));
    await vi.waitFor(() => expect(document.activeElement).toBe(dots()));
    expect(sentTo("cancelJob")).toHaveLength(0);
  });

  it("Given Assign from the three dots, then the list of techs of that job opens", async () => {
    await open(<JobsPage />);
    await press(named(lineOf("Kevin Brooks"), "What to do with Kevin Brooks"));
    await pick("Assign");

    await vi.waitFor(() => expect(words(menu())).toContain("Mike"));
  });

  it("Given a press beside the jobs, then the browser's own menu opens", async () => {
    await open(<JobsPage />);
    const event = await right(list());

    expect(event.defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
  });

  it("Given a job with a tech, then Change tech opens the list of who else can go", async () => {
    await open(<JobsPage />);
    await right(lineOf("Omar Haddad"));
    await pick("Change tech");

    await vi.waitFor(() => expect(words(menu())).toContain("Mike"));
  });

  it("Given an invoice nobody paid, then Mark paid asks how it was paid", async () => {
    api.table = () => page([unpaidGrace()]);
    await open(<JobsPage />);
    await press(pill("Not paid"));
    await right(lineOf("Grace Kim"));
    await pick("Mark paid");

    expect(document.querySelector('[role="alertdialog"], [role="dialog"]')).not.toBeNull();
    expect(sentTo("markInvoicePaid")).toHaveLength(0);
  });

  it("Given a long press of a finger, then the browser's own menu opens", async () => {
    await open(<JobsPage />);
    const event = await right(lineOf("Kevin Brooks"), "touch");

    expect(event.defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
  });

  it("Given a list too narrow for boxes, then its menu has no Choose", async () => {
    await open(<JobsPage />);
    const line = lineOf("Kevin Brooks");
    line.querySelector<HTMLElement>("[data-box]")?.style.setProperty("display", "none");
    await right(line);

    expect(labels()).toContain("Open");
    expect(labels()).not.toContain("Choose");
  });

  it("Given Cancel this job, then it asks about that one and cancels it", async () => {
    await open(<JobsPage />);
    await right(lineOf("Kevin Brooks"));
    await pick("Cancel this job");
    expect(words(question())).toContain("Cancel 1 job?");
    expect(words(question())).toContain("If a tech has it, they get a notice");
    await press(named(question() as HTMLElement, "Cancel 1 job"));
    await settle();

    expect(sentTo("cancelJob")).toHaveLength(1);
  });

  it("Given the question is closed with Keep it, then the keyboard goes on from that job", async () => {
    await open(<JobsPage />);
    await right(lineOf("Kevin Brooks"));
    await pick("Cancel this job");
    await press(named(question() as HTMLElement, "Keep it"));

    await vi.waitFor(() => expect(words(document.activeElement)).toBe("Kevin Brooks"));
  });

  it("Given Copy the address, then it is copied and said; when the browser refuses, it says so", async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("no"));
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText }, onLine: true });
    await open(
      <Messages>
        <JobsPage />
      </Messages>,
    );
    await right(lineOf("Kevin Brooks"));
    await pick("Copy the address");
    await vi.waitFor(() => expect(shown()).toContain("Address copied"));

    await right(lineOf("Kevin Brooks"));
    await pick("Copy the address");
    await vi.waitFor(() => expect(shown()).toContain("Your browser didn't let us copy."));
    vi.unstubAllGlobals();
  });

  it("Given Assign, then the list of techs of that job opens", async () => {
    await open(<JobsPage />);
    await right(lineOf("Kevin Brooks"));
    await pick("Assign");

    await vi.waitFor(() => expect(words(menu())).toContain("Mike"));
  });
});

describe("Jobs in the new look: choosing several", () => {
  const boxes = () => [...list().querySelectorAll<HTMLElement>('li [role="checkbox"]')];
  const bar = () => document.querySelector<HTMLElement>('section[aria-label="Chosen jobs"]');
  /** A box is named by the label beside it. */
  const box = (name: string) => {
    const label = [...list().querySelectorAll("label")].find((one) => words(one) === name);
    return label ? document.getElementById(label.htmlFor) : null;
  };
  const choose = (name: string) => press(box(`Choose ${name}`));
  const inBar = (name: string) => named(bar() as HTMLElement, name);
  const question = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
  const bodies = (id: string) => sentTo(id).map(({ input }) => input.body);

  beforeEach(() => {
    auth.businesses = { [A]: [...PHONES, "job.cancel"] };
    api.table = () => page([kevin(), linda(), doneJob(), job()]);
    api.answers.getJobDetail = (input) => detailsOf(api.rows)(input);
    api.answers.assignJob = () => ok({ job: {}, techNotified: true });
    api.answers.takeBackJob = () => ok({ job: {} });
    api.answers.cancelJob = () => ok({ job: {}, techNotified: true });
  });

  it("Given open and closed jobs, then only an open one can be chosen, and the box over the list chooses them all", async () => {
    await open(<JobsPage />);
    expect(box("Choose James Carter")).toBeNull();
    expect(bar()).toBeNull();

    await choose("Kevin Brooks");
    expect(words(bar()?.querySelector("p"))).toBe("1 chosen");
    const all = box("Choose all open jobs");
    expect(all?.getAttribute("aria-checked")).toBe("mixed");

    await press(all);
    expect(boxes().every((one) => one.getAttribute("aria-checked") === "true")).toBe(true);
    expect(words(bar()?.querySelector("p"))).toBe(`${boxes().length} chosen`);

    await press(inBar("Clear"));
    expect(bar()).toBeNull();
    expect(document.activeElement?.getAttribute("role")).toBe("checkbox");
  });

  it("Given two jobs are chosen, when a name is picked under Give to, then each is sent on its own and one message counts them", async () => {
    await open(
      <Messages>
        <JobsPage />
      </Messages>,
    );
    await choose("Kevin Brooks");
    await choose("Omar Haddad");

    await press(inBar("Give to"));
    await pick("Mike");

    await vi.waitFor(() => expect(shown()).toContain("2 jobs sent to Mike"));
    const sent = [...bodies("assignJob"), ...bodies("takeBackJob")];
    expect(sent).toHaveLength(2);
    for (const body of sent) expect(body).toMatchObject({ businessId: A, techId: MIKE });
    expect(bar()).toBeNull();
  });

  it.each(["on_the_way", "arrived"] as const)(
    "Given one of the chosen has a tech on the way or there (%s), then the others go and it asks about that one by name",
    async (status) => {
      api.rows = api.rows.map((one) =>
        one.customerName === "Linda Park" ? { ...one, status } : one,
      );
      await open(<JobsPage />);
      await choose("Kevin Brooks");
      await choose("Linda Park");

      await press(inBar("Give to"));
      await pick("Dani");
      await settle();

      expect(bodies("assignJob")).toHaveLength(1);
      expect(bodies("takeBackJob")).toHaveLength(0);
      expect(shown()).toContain("Linda Park, Smart lock install. Move the job to Dani?");
    },
  );

  it("Given two jobs are chosen, when they are canceled, then it asks once and each is canceled with the reason", async () => {
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await choose("Omar Haddad");

    await press(inBar("Cancel jobs"));
    expect(words(question()?.querySelector("h2"))).toBe("Cancel 2 jobs?");
    expect(sentTo("cancelJob")).toHaveLength(0);
    await press(named(question() as HTMLElement, "Cancel 2 jobs"));
    await settle();

    expect(bodies("cancelJob")).toEqual([
      { businessId: A, reason: "Customer canceled" },
      { businessId: A, reason: "Customer canceled" },
    ]);
    expect(new Set(sentTo("cancelJob").map(({ input }) => input.params?.jobId)).size).toBe(2);
    expect(question()).toBeNull();
    expect(bar()).toBeNull();
  });

  it("Given one of them is refused, then only that one stays chosen, and the question says so", async () => {
    const refused = kevin();
    api.table = () => page([refused, job()]);
    api.answers.cancelJob = ({ params }) =>
      params?.jobId === refused.id ? failed("internal_error") : ok({ job: {}, techNotified: true });
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await choose("Omar Haddad");
    await press(inBar("Cancel jobs"));
    await press(named(question() as HTMLElement, "Cancel 2 jobs"));
    await settle();

    expect(words(question()?.querySelector("h2"))).toBe("Cancel 1 job?");
    expect(words(question())).toContain("Not canceled yet: Kevin Brooks.");
  });

  it("Given a refused one leaves the list, as it was closed meanwhile, then the question still says so", async () => {
    const refused = kevin();
    api.table = () => page([refused, job()]);
    api.answers.cancelJob = () => {
      api.table = () => page([doneJob()]);
      return failed("illegal_status_change");
    };
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await press(inBar("Cancel jobs"));
    await press(named(question() as HTMLElement, "Cancel 1 job"));
    await settle();

    expect(bar()).toBeNull();
    expect(words(question())).toContain("Not canceled yet: Kevin Brooks.");
  });

  it("Given the canceled ones leave the list, then the keyboard goes on from the list", async () => {
    const gone = kevin();
    api.table = () => page([gone, linda()]);
    api.answers.cancelJob = () => {
      api.table = () => page([linda()]);
      return ok({ job: {}, techNotified: false });
    };
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await press(inBar("Cancel jobs"));
    await press(named(question() as HTMLElement, "Cancel 1 job"));

    await vi.waitFor(() => expect(document.activeElement?.closest(".jobs-days")).not.toBeNull());
  });

  it("Given every job of the list was canceled, then the keyboard still goes on from the list", async () => {
    const gone = kevin();
    api.table = () => page([gone]);
    api.answers.cancelJob = () => {
      api.table = () => page([doneJob()]);
      return ok({ job: {}, techNotified: false });
    };
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await press(inBar("Cancel jobs"));
    await press(named(question() as HTMLElement, "Cancel 1 job"));
    await settle();

    await vi.waitFor(() => expect(question()).toBeNull());
    expect(box("Choose Kevin Brooks")).toBeNull();
    expect(document.activeElement?.closest(".jobs-days")).not.toBeNull();
  });

  it("Given the list has not read again yet, then the canceled ones are not chosen any more", async () => {
    const [one, other] = [kevin(), job()];
    api.table = () => page([one, other]);
    api.answers.cancelJob = () => ok({ job: {}, techNotified: false });
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await press(inBar("Cancel jobs"));
    await press(named(question() as HTMLElement, "Cancel 1 job"));

    await vi.waitFor(() => expect(bar()).toBeNull());
  });

  it("Given a chosen job is not in the next list, when the first list is back, then it is not chosen", async () => {
    const [one, other] = [kevin(), job()];
    api.table = (body) => page(body.unpaid ? [other] : [one, other]);
    await open(<JobsPage />);
    await choose("Kevin Brooks");
    await press(pill("Not paid"));
    expect(bar()).toBeNull();

    await press(pill("All"));

    expect(box("Choose Kevin Brooks")?.getAttribute("aria-checked")).toBe("false");
    expect(bar()).toBeNull();
  });

  it("Given jobs were given together, when one of them is given again on its own, then the message is about that one", async () => {
    const [one, other] = [kevin(), job()];
    api.table = () => page([one, other]);
    await open(
      <Messages>
        <JobsPage />
      </Messages>,
    );
    await choose("Kevin Brooks");
    await choose("Omar Haddad");
    await press(inBar("Give to"));
    await pick("Mike");
    await vi.waitFor(() => expect(shown()).toContain("2 jobs sent to Mike"));

    await press(named(lineOf("Kevin Brooks"), "Assign Kevin Brooks"));
    await pick("Mike");

    await vi.waitFor(() => expect(shown()).toContain("Kevin Brooks sent to Mike"));
  });

  it("Given someone who may neither assign nor cancel, then no line has a box", async () => {
    auth.businesses = { [A]: ["job.view_all", "customer.view"] };
    await open(<JobsPage />);
    expect(boxes()).toHaveLength(0);
    expect(box("Choose all open jobs")).toBeNull();
  });
});

describe("Jobs in the new look: the other states", () => {
  it("Given loading, an error and no match, then each shows as today's page does", async () => {
    api.table = never;
    await open(<JobsPage />);
    expect(shown()).toContain("Loading jobs list…");
    tearDown();

    setUp();
    api.table = () => failed("internal");
    await open(<JobsPage />);
    expect(shown()).toContain("Jobs couldn't load");
    expect(pictureOf(document)).toBe("works");
    tearDown();

    setUp();
    api.table = (body) => (body.statuses ? page([]) : page([job()]));
    await open(<JobsPage />);
    await press(pill("Done"));
    expect(shown()).toContain("No jobs match these filters");
    expect(pictureOf(document)).toBe("search");
    await press(named(document, "Clear filters"));
    expect(titles()).toEqual(["Today1 job"]);
  });

  it("Given Not paid with nothing in it, then it is good news: a cup of coffee", async () => {
    api.table = (body) => (body.unpaid ? page([]) : page([job()]));
    await open(<JobsPage />);
    await press(pill("Not paid"));

    expect(shown()).toContain("Everyone has paid");
    expect(pictureOf(document)).toBe("done");
  });

  it("Given no connection, then the held jobs stay under a banner that says so", async () => {
    await open(<JobsPage />);
    api.table = () => failed("service_unavailable");
    await press(pill("Done"));

    expect(shown()).toContain("You're offline");
  });

  it("Given no jobs at all, then the page is the way to the first one, with nothing to filter", async () => {
    api.table = () => page([], { allJobs: 0 });
    await open(<JobsPage />);

    expect(shown()).toContain("Your first job starts with a phone call");
    expect(pictureOf(document)).toBe("jobs");
    expect(pills()).toEqual([]);
  });

  it("Given a 403 after the list showed, then no job, no question and no name of one is left", async () => {
    await open(<JobsPage />);
    await press(named(lineOf("Linda Park"), "Carlos. Change the tech of Linda Park"));
    await pick("Dani");
    api.table = () => failed("permission_denied");

    await press(pill("Done"));

    expect(shown()).not.toMatch(/Linda|is on the way|Omar/);
  });

  it("Given the new look is off, then Jobs is today's page", async () => {
    look.setting = "off";
    await open(<JobsPage />);

    expect(document.querySelector(".jobs-days")).toBeNull();
    expect(document.querySelector("table")).not.toBeNull();
    expect(shown()).toContain("What needs you first, then day by day.");
    expect(document.querySelector('[aria-label^="What to do with"]')).toBeNull();
  });
});

// B951: as the phone app's Jobs (design/v4/servlex-look/23-my-jobs.webp, "Jobs, with a sign").
describe("Jobs in a phone's window", () => {
  const wide = window.innerWidth;
  beforeEach(() => {
    window.innerWidth = 390;
  });
  afterEach(() => {
    window.innerWidth = wide;
  });

  it("Given the list, then a row is who over what, and the time or money over the step", async () => {
    await open(<JobsPage />);

    expect(words(lineOf("Kevin Brooks"))).toMatch(/^Kevin Brooks.*M.*Assign/);
    expect(words(lineOf("Omar Haddad"))).toMatch(/^Omar Haddad.*Dani.*5:15 PM/);
    expect(document.querySelector('[aria-label^="What to do with"]')).toBeNull();
  });

  it("Given Assign or the row is pressed, then who can go opens, or the job", async () => {
    await open(<JobsPage />);

    await press(named(lineOf("Kevin Brooks"), "Assign Kevin Brooks"));
    expect(names().length).toBeGreaterThan(0);
    await press(named(lineOf("Omar Haddad"), "Omar Haddad"));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("Given Not paid, then what is still to pay has Mark paid", async () => {
    api.table = () => page([unpaidGrace()]);
    await open(<JobsPage />);
    await press(pill("Not paid"));

    expect(words(lineOf("Grace"))).toMatch(/\$[\d.,]+ not paidMark paid$/);
  });
});
