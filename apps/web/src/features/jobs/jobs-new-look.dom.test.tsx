// The web Jobs page in the new look (B910): the whole page with its hooks in happy-dom; the API and the signed
// in person are fakes (test/jobs-page.fake.tsx). 2:10 PM on Tuesday 2026-12-22 in Chicago.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Jobs on the web)
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  CARLOS,
  DANI,
  dialog,
  doneJob,
  failed,
  fortyJobs,
  freeTechs,
  grace,
  job,
  kevin,
  linda,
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
  unpaidGrace,
  words,
} from "../../../test/jobs-page.fake";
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
const parts = (name: string) => [...lineOf(name).children].map((one) => words(one));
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

  it("Given the person does jobs too and has techs, then Mine asks for their own, which say You", async () => {
    auth.userId = DANI;
    await open(<JobsPage />);

    expect(parts("Omar Haddad")[3]).toBe("DRYou");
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

    expect(lineOf("Kevin Brooks").querySelectorAll("button")).toHaveLength(1);
    expect(lineOf("Omar Haddad").querySelectorAll("button")).toHaveLength(1);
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
    tearDown();

    setUp();
    api.table = (body) => (body.statuses ? page([]) : page([job()]));
    await open(<JobsPage />);
    await press(pill("Done"));
    expect(shown()).toContain("No jobs match these filters");
    await press(named(document, "Clear filters"));
    expect(titles()).toEqual(["Today1 job"]);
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
  });
});
