// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner; B904). Design:
// design/v4/servlex-look/2-web-uses-its-width.webp, 23-my-jobs-web.webp, 15-web-owner-alone.webp.
// The whole page with its hooks in happy-dom. No network: getApi is a fake that answers by route id.
import type { Board, BoardJob, Calendar, FreeTech, FreeTechs, TodayTech } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../test/board.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { loadMessagePlace, Messages, NewJobOpener } from "../ui";
import { DashboardPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const ME = "0193b6a0-7c00-7000-8000-0000000000d0";
const CHRIS = "0193b6a0-7c00-7000-8000-0000000000d1";
const DANA = "0193b6a0-7c00-7000-8000-0000000000d2";
const NAMES: Record<string, string> = {
  [ME]: "Sam Carter",
  [CHRIS]: "Chris Lane",
  [DANA]: "Dana Stone",
};

const OWNER = [
  "job.create",
  "job.assign",
  "job.view_all",
  "job.update_status",
  "job.close",
  "customer.view",
  "balance.view_all",
  "team.manage",
];

/** Monday 12:10 PM in Chicago (UTC-6). */
const NOW = "2026-12-28T18:10:00Z";
/** An hour of that day in Chicago. */
const at = (clock: string) => new Date(`2026-12-28T${clock}:00-06:00`).toISOString();

type Answer =
  | { ok: true; value: unknown }
  | { ok: false; status: number; error: { code: string; message: string } };
interface Input {
  params?: { jobId?: string };
  body?: Record<string, unknown>;
}
const ok = (value: unknown): Answer => ({ ok: true, value });
const failed = (code: string, status = 500): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      return api.answer(route.id, input);
    },
  }),
}));
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));
const session = vi.hoisted(() => ({
  liveJobs: undefined as unknown,
  businesses: {} as Record<string, readonly string[]>,
}));
vi.mock("../auth", () => ({
  useBusinesses: () => session.businesses,
  useUserId: () => "0193b6a0-7c00-7000-8000-0000000000d0",
  getWebAuth: () => ({ liveJobs: session.liveJobs }),
}));

type JobParts = Partial<BoardJob> & { address?: string; quotedPriceCents?: number };
const job = (customerName: string, clock: string, parts: JobParts = {}): BoardJob =>
  boardJob({
    customerName,
    scheduledAt: at(clock),
    since: at(clock),
    address: "18 Linden Ave, Springfield, NJ 07081",
    quotedPriceCents: 15000,
    ...(parts.techId && { techName: NAMES[parts.techId] ?? null }),
    ...parts,
  });

const nina = () => job("Nina Patel", "14:15");
const grace = (techId = DANA) => job("Grace Kim", "13:00", { status: "accepted", techId });
const owen = () => job("Owen Clark", "11:45", { status: "on_the_way", techId: CHRIS });
const lucy = (techId = DANA) => job("Lucy Hale", "11:30", { status: "arrived", techId });
const alice = () =>
  job("Alice Wong", "08:00", {
    status: "done",
    techId: CHRIS,
    amountCents: 24000,
    paymentMethod: "card",
  });

const tech = (id: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name: NAMES[id] ?? "",
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const freeTech = (id: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name: NAMES[id] ?? "",
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});

const ON_THE_STREET: readonly string[] = ["on_the_way", "arrived"];
/** What the fake API holds. */
const world = {
  jobs: [] as BoardJob[],
  techs: [] as TodayTech[],
  parts: {} as Partial<Board>,
  free: [] as FreeTech[],
  board: null as (() => Answer) | null,
  calendar: null as (() => Answer) | null,
  assign: (_input: Input): Answer | Promise<Answer> => ok({ job: {} }),
  move: (_input: Input): Answer => ok({ job: {} }),
};

function theBoard(): Board {
  const open = world.jobs.filter(({ status }) => status !== "done");
  const closed = world.jobs.filter(({ status }) => status === "done");
  return board({
    day: "2026-12-28",
    openNow: open.filter(({ status }) => ON_THE_STREET.includes(status)),
    today: open.filter(({ status }) => !ON_THE_STREET.includes(status)),
    closed,
    techs: world.techs,
    totals: {
      jobs: world.jobs.length,
      done: closed.length,
      inProgress: 0,
      bookedCents: 157500,
      paidCents: 33550,
      techsOweCents: null,
      leftCents: null,
    },
    ...world.parts,
  });
}

function theCalendar(): Calendar {
  return {
    timeZone: "America/Chicago",
    from: "2026-12-28",
    days: 1,
    techs: world.techs.map(({ id, name }) => ({ id, name: name ?? "" })),
    jobs: world.jobs.map((one) => ({
      id: one.id,
      status: one.status,
      urgent: one.urgent,
      techId: one.techId,
      jobType: one.jobType,
      address: one.address ?? "",
      start: one.scheduledAt ?? one.since,
      minutes: 45,
      quotedPriceCents: null,
      offeredTo: 0,
      customerName: one.customerName,
      lateSince: null,
      techPhone: null,
    })),
  };
}

function answer(route: string, input: unknown): Answer | Promise<Answer> {
  const asked = input as Input;
  switch (route) {
    case "getBoard":
      return world.board?.() ?? ok(theBoard());
    case "getCalendar":
      return world.calendar?.() ?? ok(theCalendar());
    case "getFreeTechs":
      return ok({
        jobId: asked.params?.jobId ?? "",
        timeZone: "America/Chicago",
        start: at("14:15"),
        minutes: 45,
        techs: world.free,
        job: { number: 1001, customerName: "Nina Patel", quotedPriceCents: null, offeredTo: 0 },
      } satisfies FreeTechs);
    case "getJobDetail": {
      // All that a move reads of it.
      const one = world.jobs.find(({ id }) => id === asked.params?.jobId);
      return one ? ok({ job: one }) : failed("not_found", 404);
    }
    case "assignJob":
    case "takeBackJob":
      return world.assign(asked);
    case "moveJobStatus":
      return world.move(asked);
    case "searchJobs":
      return ok({ items: [{ id: A }], nextCursor: null, totals: [] });
    case "getMyLogin":
      return ok({ email: "sam@example.com", username: null, name: "Sam Carter" });
    default:
      return failed("not_found", 404);
  }
}

let host: HTMLElement;
let root: Root;
const newJob = vi.fn();

const settle = async (ms = 5) => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
};

let client: QueryClient;
async function open(actions: readonly string[] = OWNER) {
  session.liveJobs = createFakeLiveJobs("live").liveJobs;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await showBusiness(A, actions);
}

/** Today of this business, on the page that is open. */
async function showBusiness(id: string, actions: readonly string[] = OWNER) {
  session.businesses = { [id]: actions };
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Messages>
          <NewJobOpener value={newJob}>
            <DashboardPage />
          </NewJobOpener>
        </Messages>
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const wordsOf = (scope: Element | null | undefined) =>
  [...(scope?.childNodes ?? [])]
    .map((node): string =>
      node.nodeType === 3 ? (node.textContent ?? "") : wordsOf(node as Element),
    )
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
const nameOf = (button: Element) => button.getAttribute("aria-label") ?? wordsOf(button);
const pageButton = (name: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll("button")].find((one) => nameOf(one) === name) as HTMLElement;
const press = async (target: HTMLElement) => {
  await act(async () => target.click());
  await settle(60);
};

/** The groups of jobs, in order, each with its customers. */
const groups = () =>
  [...host.querySelectorAll<HTMLElement>(".today-jobs section[aria-labelledby]")]
    .filter((one) => one.querySelector(".today-rows"))
    .map((section) => ({
      title: wordsOf(section.querySelector("h2, h3")),
      jobs: [...section.querySelectorAll(".today-row")].map((row) =>
        wordsOf(row.querySelector("button")),
      ),
    }));
const row = (customer: string) =>
  [...host.querySelectorAll<HTMLElement>(".today-row")].find((one) =>
    wordsOf(one).includes(customer),
  ) as HTMLElement;
const team = () => host.querySelector<HTMLElement>('[aria-label="The team"]') as HTMLElement;
const teamCard = (name: string) =>
  [...team().querySelectorAll<HTMLElement>("header ~ div > div")].find(
    (one) => wordsOf(one.querySelector("p")) === name,
  ) as HTMLElement;
const sent = (route: string) => api.calls.filter((one) => one.route === route);
const mascot = () => host.querySelector(".today-quiet img, .today-quiet video, .today-quiet svg");
const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]');

/** What the mouse holds, by its own kind of data. */
const held = { types: [] as string[] };
function dragEvent(type: string) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const setData = (kind: string) => {
    held.types = [kind];
  };
  Object.assign(event, { dataTransfer: { setData, effectAllowed: "", types: held.types } });
  return event;
}
async function drag(customer: string, name: string) {
  const line = row(customer);
  await act(async () => line.dispatchEvent(dragEvent("dragstart")));
  const target = teamCard(name);
  await act(async () => target.dispatchEvent(dragEvent("dragenter")));
  const over = wordsOf(target);
  await act(async () => target.dispatchEvent(dragEvent("drop")));
  await act(async () => line.dispatchEvent(dragEvent("dragend")));
  await settle();
  return over;
}

// The message's own file, before the clock is a fake one.
beforeAll(async () => {
  await loadMessagePlace();
});
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW) });
  api.calls.length = 0;
  api.answer = answer;
  look.setting = "on";
  Object.assign(world, {
    jobs: [nina(), grace(), owen(), lucy(), alice()],
    techs: [tech(ME), tech(CHRIS), tech(DANA)],
    parts: {},
    free: [freeTech(DANA), freeTech(CHRIS), freeTech(ME)],
    board: null,
    calendar: null,
    assign: () => ok({ job: {} }),
    move: () => ok({ job: {} }),
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
const HIGH = window.innerHeight;
afterEach(() => {
  window.innerHeight = HIGH;
  act(() => root.unmount());
  document.body.replaceChildren();
  newJob.mockReset();
  vi.useRealTimers();
});

describe("Today in the new look: the day", () => {
  it("Given the setting is off, then today's page shows as before", async () => {
    look.setting = "off";

    await open();

    expect(host.querySelector(".today-day")).toBeNull();
    expect(wordsOf(host.querySelector("h1"))).toBe("Good afternoon, Sam");
  });

  it("Given jobs in every step, then each shows once under its step, done last, beside the team with the reader last", async () => {
    await open();

    expect(wordsOf(host.querySelector("h1"))).toBe("Today");
    expect(groups()).toEqual([
      { title: "Needs a tech", jobs: ["Nina Patel"] },
      { title: "Accepted", jobs: ["Grace Kim"] },
      { title: "On the way", jobs: ["Owen Clark"] },
      { title: "Arrived", jobs: ["Lucy Hale"] },
      { title: "Done", jobs: ["Alice Wong"] },
    ]);
    expect(
      [...team().querySelectorAll("p")]
        .map(wordsOf)
        .filter((one) => one in { Chris: 1, Dana: 1, You: 1 }),
    ).toEqual(["Chris", "Dana", "You"]);
    expect(wordsOf(row("Alice Wong"))).toContain("Paid, card");
    // Only a step is a solid cell.
    expect(row("Alice Wong").innerHTML).not.toContain("bg-step-done");
  });

  it("Given jobs on the way and arrived, then only those have the live dot, said in words (B999)", async () => {
    await open();

    const live = ["Nina Patel", "Grace Kim", "Owen Clark", "Lucy Hale", "Alice Wong"].filter(
      (one) => wordsOf(row(one)).includes("Live now"),
    );
    expect(live).toEqual(["Owen Clark", "Lucy Hale"]);
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look
  it("Given a done job with tax on top, then its row says all the customer paid, as Booked counts it", async () => {
    world.jobs = [{ ...alice(), taxCents: 1_920 }];

    await open();

    expect(wordsOf(row("Alice Wong"))).toContain("$259.20");
  });

  it("Given a job on its way 25 minutes late, then the blue card says it and the numbers are of the day", async () => {
    const late = owen();
    world.jobs = [nina(), late, alice()];
    world.parts = {
      needsYou: [{ reason: "late", job: late, lateSince: at("11:45"), techPhone: "+12025550308" }],
      needsYouCount: 1,
    };

    await open();

    const words = wordsOf(host.querySelector(".today-day"));
    expect(words).toContain("Chris is 25 min late Owen Clark, 11:45 AM");
    expect(pageButton("Call Chris")).toBeDefined();
    expect(words).toContain("1 of 3");
    expect(words).toContain("$1,575");
    expect(words).toContain("$335.50");
    expect(wordsOf(row("Owen Clark"))).toContain("25 min late");
    expect(wordsOf(teamCard("Chris"))).toContain("25 min late to Owen");
  });

  it("Given five jobs in a step, then three show until Show 2 more is pressed; the step alone shows all, a second press brings back the rest", async () => {
    window.innerHeight = 600;
    world.jobs = [...["Ann", "Bo", "Cy", "Di", "Ed"].map((name) => job(name, "15:00")), alice()];
    await open();
    expect(groups()[0]?.jobs).toHaveLength(3);

    await press(pageButton("Show 2 more"));
    expect(groups()[0]?.jobs).toHaveLength(5);

    await press(pageButton("Needs a tech, 5 jobs"));
    expect(groups().map(({ title }) => title)).toEqual(["Needs a tech"]);
    expect(groups()[0]?.jobs).toHaveLength(5);

    await press(pageButton("Needs a tech, 5 jobs"));
    expect(groups().map(({ title }) => title)).toEqual(["Needs a tech", "Done"]);
  });

  // The whole window on the web (B952).
  it("Given a window with room for every job, then none hides behind Show more", async () => {
    window.innerHeight = 906;
    world.jobs = [...["Ann", "Bo", "Cy", "Di", "Ed"].map((name) => job(name, "15:00")), alice()];
    await open();

    expect(groups()[0]?.jobs).toHaveLength(5);
  });

  it("Given a step's title is pressed, then its jobs go and their count stays; pressed again they are back", async () => {
    world.jobs = [job("Ann", "15:00"), job("Bo", "15:00"), alice()];
    await open();
    const title = () =>
      [...host.querySelectorAll<HTMLButtonElement>("h2 button")].find(
        (one) => one.textContent === "Needs a tech",
      ) as HTMLButtonElement;

    await press(title());
    expect(title()?.getAttribute("aria-expanded")).toBe("false");
    expect(title()?.closest("section")?.querySelectorAll("li")).toHaveLength(0);
    expect(title()?.closest("section")?.textContent).toContain("2");

    await press(title());
    expect(groups()[0]?.jobs).toEqual(["Ann", "Bo"]);
  });

  it("Given only one step has jobs, then still three show, and an all done day shows them all", async () => {
    window.innerHeight = 500;
    world.jobs = ["Ann", "Bo", "Cy", "Di"].map((name) => job(name, "15:00"));
    await open();
    expect(groups()[0]?.jobs).toHaveLength(3);

    world.jobs = world.jobs.map((one) => ({ ...one, status: "done", techId: CHRIS }));
    await settle(12_000);
    expect(groups()).toEqual([{ title: "Done", jobs: ["Ann", "Bo", "Cy", "Di"] }]);
  });

  it("Given a step shows alone and its last job moves on, then all show, also when a job comes to it later", async () => {
    await open();
    await press(pageButton("Needs a tech, 1 job"));
    expect(groups()).toHaveLength(1);

    const [first, ...rest] = world.jobs;
    world.jobs = rest;
    await settle(12_000);
    world.jobs = [first as BoardJob, ...rest];
    await settle(12_000);

    expect(groups()).toHaveLength(5);
  });

  it("Given the morning, then it greets by name, and the button gives the first job that waits", async () => {
    vi.setSystemTime(new Date(at("07:30")));
    world.jobs = [nina(), grace()];
    await open();

    const words = wordsOf(host.querySelector(".today-day"));
    expect(words).toContain("Good morning, Sam 2 jobs, 1 still needs a tech");
    await press(pageButton("Assign Nina Patel"));
    await settle(60);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    // One way to give a job: its panel, where who can take it comes first (B957).
    expect(sent("getJobDetail")).toHaveLength(1);
  });

  it("Given nothing needs the owner, then the card says the next job", async () => {
    world.jobs = [grace(), alice()];
    await open();

    expect(wordsOf(host)).toContain("Nothing needs you now Next is Grace Kim at 1:00 PM");
  });

  it("Given no price and who may not see how it was paid, then neither is made up", async () => {
    world.jobs = [
      { ...nina(), quotedPriceCents: null },
      { ...alice(), paymentMethod: "cash" },
    ];

    await open(OWNER.filter((one) => one !== "job.close"));

    expect(wordsOf(row("Nina Patel"))).not.toContain("$");
    expect(wordsOf(row("Alice Wong"))).not.toContain("cash");
    expect(wordsOf(row("Alice Wong"))).toContain("Done");
  });
});

describe("Today in the new look: my jobs", () => {
  it("Given the owner has two jobs, then My jobs is first, only the first has the next step, and they are in no other group", async () => {
    world.jobs = [nina(), grace(ME), job("Tom Reed", "16:00", { status: "accepted", techId: ME })];

    await open();

    expect(groups()).toEqual([
      { title: "My jobs", jobs: ["Grace Kim", "Tom Reed"] },
      { title: "Needs a tech", jobs: ["Nina Patel"] },
    ]);
    expect(wordsOf(host.querySelector(".today-jobs"))).toContain("2 left");
    await press(pageButton("On my way Grace Kim"));
    expect(sent("moveJobStatus")[0]?.input).toMatchObject({
      body: { businessId: A, status: "on_the_way", techId: ME },
    });
    expect(pageButton("On my way Tom Reed")).toBeUndefined();
  });

  it("Given the step can't be saved, then a sentence says so and the job is where it was", async () => {
    world.jobs = [grace(ME)];
    world.move = () => failed("illegal_status_change", 409);
    await open();

    await press(pageButton("On my way Grace Kim"));

    expect(wordsOf(host)).toContain("This job changed. Check how it is now and try again.");
    expect(groups()[0]).toEqual({ title: "My jobs", jobs: ["Grace Kim"] });
  });

  it("Given a business of one, then nobody is asked who goes: Take it takes it, and the day shows by the hour", async () => {
    world.techs = [tech(ME)];
    world.jobs = [nina(), grace(ME)];
    await open();

    const words = wordsOf(host);
    expect(words).toContain("Not taken yet");
    expect(words).not.toMatch(/Needs a tech|My jobs|The team|Assign/);
    expect(words).toContain("Your day");

    // The row's button and the blue card's do the same.
    await press(pageButton("Take it Nina Patel", row("Nina Patel")));
    expect(sent("assignJob")[0]?.input).toMatchObject({ body: { techId: ME } });
    expect(wordsOf(document.body)).toContain("Nina Patel is your job now");
  });
});

describe("Today in the new look: a business of one", () => {
  it("Given the card's Take it, then the job is taken with no list to pick from", async () => {
    world.techs = [tech(ME)];
    world.jobs = [nina()];
    await open();

    await press(pageButton("Take it Nina Patel"));

    expect(sent("getFreeTechs")).toHaveLength(0);
    expect(wordsOf(document.body)).toContain("Nina Patel is your job now");
    expect(sent("assignJob")[0]?.input).toMatchObject({ body: { techId: ME } });
  });

  const hours = () =>
    [...host.querySelectorAll<HTMLElement>('[aria-label="Your day"] button')]
      .map((one) => wordsOf(one))
      .filter((words) => words.startsWith("Add a job at"));

  it("Given free hours ahead, then the day says from when it is free, and a press on an hour starts a job there, none that passed (B908, B953)", async () => {
    world.techs = [tech(ME)];
    world.jobs = [grace(ME), alice()];
    await open();

    expect(wordsOf(host.querySelector(".today-own"))).toContain("Free from 1:45 PM");
    expect(hours()).toEqual([
      "Add a job at 12:15 PM",
      "Add a job at 1:45 PM",
      "Add a job at 3:00 PM",
      "Add a job at 4:00 PM",
      "Add a job at 5:00 PM",
      "Add a job at 6:00 PM",
      "Add a job at 7:00 PM",
      "Add a job at 8:00 PM",
      "Add a job at 9:00 PM",
      "Add a job at 10:00 PM",
      "Add a job at 11:00 PM",
    ]);
    await press(pageButton("Add a job at 1:45 PM"));

    expect(newJob).toHaveBeenCalledWith(undefined, {
      businessId: A,
      scheduledAt: at("13:45"),
      techId: ME,
    });
  });

  it("Given nothing planned, then Free all day; who can't add a job has no hour to press (B908, B953)", async () => {
    world.techs = [tech(ME)];
    world.jobs = [];
    await open();
    expect(wordsOf(host.querySelector(".today-own"))).toContain(
      "Free all day Press an hour to add a job.",
    );
    expect(hours()).toHaveLength(12);
    act(() => root.unmount());
    root = createRoot(host);

    await open(OWNER.filter((one) => one !== "job.create"));
    expect(wordsOf(host.querySelector(".today-own"))).toContain("Free all day");
    expect(wordsOf(host)).not.toContain("Press an hour");
    expect(hours()).toEqual([]);
  });

  it("Given jobs, then the bar of steps stands there too (B953)", async () => {
    world.techs = [tech(ME)];
    world.jobs = [grace(ME)];
    await open();

    expect(pageButton("Accepted, 1 job")).toBeDefined();
  });
});

describe("Today in the new look: giving a job", () => {
  it("Given a job that has a tech, when another name is picked in its row, then it moves as Change tech does and the keyboard goes on from it", async () => {
    world.assign = ({ body }) => {
      world.jobs = world.jobs.map((one) =>
        one.customerName === "Grace Kim"
          ? { ...one, techId: body?.techId as string, techName: "Chris Lane" }
          : one,
      );
      return ok({ job: {} });
    };
    await open();
    await press(pageButton("Dana. Change the tech of Grace Kim"));
    const chris = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((one) =>
      wordsOf(one).includes("Chris Lane"),
    );

    await press(chris as HTMLElement);

    expect(sent("takeBackJob")[0]?.input).toMatchObject({ body: { techId: CHRIS } });
    expect(wordsOf(row("Grace Kim"))).toContain("Chris");
    expect(document.activeElement).not.toBe(document.body);
  });

  it("Given a job on the way is dropped on a name, when Move it is pressed, then it moves", async () => {
    await open();
    await drag("Owen Clark", "Dana");

    await press(pageButton("Move it"));

    expect(sent("takeBackJob")[0]?.input).toMatchObject({ body: { techId: DANA } });
  });

  it("Given its tech is already there, when another name is picked in its row, then it asks first and Move it moves it", async () => {
    await open();
    await press(pageButton("Dana. Change the tech of Lucy Hale"));
    const chris = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((one) =>
      wordsOf(one).includes("Chris Lane"),
    );
    await press(chris as HTMLElement);
    expect(wordsOf(dialog())).toContain("Dana Stone is already there");
    expect(sent("takeBackJob")).toHaveLength(0);

    await press(pageButton("Move it"));

    expect(sent("takeBackJob")[0]?.input).toMatchObject({ body: { techId: CHRIS } });
  });

  it("Given its tech sets off while the job is held, when it is dropped, then the question still comes", async () => {
    await open();
    const line = row("Grace Kim");
    await act(async () => line.dispatchEvent(dragEvent("dragstart")));
    world.jobs = world.jobs.map((one) =>
      one.customerName === "Grace Kim" ? { ...one, status: "on_the_way" } : one,
    );
    await settle(12_000);

    await act(async () => teamCard("Chris").dispatchEvent(dragEvent("drop")));
    await settle();

    expect(wordsOf(dialog())).toContain("Dana Stone is on the way");
    expect(sent("takeBackJob")).toHaveLength(0);
  });

  it("Given its tech set off and Today has not read it yet, when it is dropped, then the question still comes", async () => {
    await open();
    world.jobs = world.jobs.map((one) =>
      one.customerName === "Grace Kim" ? { ...one, status: "on_the_way" } : one,
    );

    await drag("Grace Kim", "Chris");

    expect(wordsOf(dialog())).toContain("Dana Stone is on the way");
    expect(sent("takeBackJob")).toHaveLength(0);
  });

  it("Given a file is dropped on a name, then nothing is sent", async () => {
    await open();
    await act(async () => row("Nina Patel").dispatchEvent(dragEvent("dragstart")));
    held.types = ["Files"];

    await act(async () => teamCard("Chris").dispatchEvent(dragEvent("drop")));
    await settle();

    expect(sent("assignJob")).toHaveLength(0);
  });

  it("Given two jobs both clash, then both are asked, one after the other", async () => {
    world.jobs = [nina(), job("Eva Lind", "14:30")];
    world.assign = () => failed("tech_busy", 409);
    world.free = [freeTech(DANA, { overlapMinutes: 20 })];
    await open();
    await drag("Nina Patel", "Dana");
    // A slow answer can land while the first question is open.
    await drag("Eva Lind", "Dana");
    expect(sent("assignJob")).toHaveLength(2);

    await press(pageButton("Pick another tech"));

    expect(dialog()).not.toBeNull();
  });

  it("Given a job is dropped twice before the page can draw it, then one is sent", async () => {
    await open();
    await act(async () => row("Nina Patel").dispatchEvent(dragEvent("dragstart")));

    await act(async () => {
      teamCard("Dana").dispatchEvent(dragEvent("drop"));
      teamCard("Chris").dispatchEvent(dragEvent("drop"));
    });
    await settle();

    expect(sent("assignJob")).toHaveLength(1);
  });

  it("Given a question is open and the business is another one, then the question is gone", async () => {
    world.jobs = [owen()];
    await open();
    await drag("Owen Clark", "Dana");
    const before = dialog();

    await showBusiness(B);
    await showBusiness(A);

    expect(before).not.toBeNull();
    expect(dialog()).toBeNull();
  });

  it("Given a name is picked in the row, then who can go first is on top, me after who is free as well, and the job is sent", async () => {
    world.free = [
      freeTech(ME),
      freeTech(CHRIS, { overlapMinutes: 20, freeFrom: at("15:00") }),
      freeTech(DANA),
    ];
    await open();
    const button = pageButton("Assign Nina Patel", row("Nina Patel"));
    await act(async () => button.click());
    await settle(60);
    const names = [...document.querySelectorAll('[role="menuitem"]')].map(wordsOf);
    expect(
      names.map((one) => /Dana Stone|Chris Lane|I'll take it|Ask several/.exec(one)?.[0]),
    ).toEqual(["Dana Stone", "I'll take it", "Chris Lane", "Ask several"]);

    await press(document.querySelector('[role="menuitem"]') as HTMLElement);

    expect(sent("assignJob")[0]?.input).toMatchObject({
      body: { businessId: A, techId: DANA },
    });
    expect(wordsOf(document.body)).toContain("Nina Patel sent to Dana");
  });

  it("Given two are asked from the row, then both get the offer and nobody is given the job", async () => {
    world.free = [freeTech(ME), freeTech(CHRIS), freeTech(DANA)];
    await open();
    await act(async () => pageButton("Assign Nina Patel", row("Nina Patel")).click());
    await settle(60);
    const last = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].at(-1);
    await press(last() as HTMLElement);
    for (const box of document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')) {
      await press(box);
    }
    await press(last() as HTMLElement);

    expect(sent("sendOffers")[0]?.input).toMatchObject({
      body: { techIds: expect.arrayContaining([CHRIS, DANA]) },
    });
    expect(sent("assignJob")).toHaveLength(0);
  });

  it("Given a job is dropped on a name, then the name says what will happen and the job is sent", async () => {
    await open();

    const over = await drag("Nina Patel", "Chris");

    expect(over).toContain("Drop it to send it");
    expect(sent("assignJob")[0]?.input).toMatchObject({ body: { techId: CHRIS } });
  });

  it("Given it is dropped on You, then it is the owner's own job", async () => {
    await open();

    const over = await drag("Nina Patel", "You");

    expect(over).toContain("Drop it to take it");
    expect(sent("assignJob")[0]?.input).toMatchObject({ body: { techId: ME } });
    expect(wordsOf(document.body)).toContain("Nina Patel is your job now");
  });

  it("Given the tech has another job then, then the overlap question comes first, and only the yes sends it over", async () => {
    world.assign = ({ body }) => (body?.allowOverlap ? ok({ job: {} }) : failed("tech_busy", 409));
    world.free = [
      freeTech(DANA, {
        overlapMinutes: 20,
        clashes: [{ jobId: world.jobs[1]?.id ?? "", start: at("13:00"), minutes: 45 }],
      }),
      freeTech(CHRIS),
    ];
    await open();

    await drag("Nina Patel", "Dana");
    expect(dialog()).not.toBeNull();
    expect(sent("assignJob")).toHaveLength(1);

    const yes = [...(dialog()?.querySelectorAll("button") ?? [])].find((one) =>
      /anyway/i.test(nameOf(one)),
    );
    await press(yes as HTMLElement);
    expect(sent("assignJob")[1]?.input).toMatchObject({
      body: { techId: DANA, allowOverlap: true },
    });
  });

  it("Given its tech is on the way there, then it is asked first, and Keep Chris sends nothing", async () => {
    await open();

    await drag("Owen Clark", "Dana");

    expect(wordsOf(dialog())).toContain("Chris Lane is on the way");
    await press(pageButton("Keep Chris Lane"));
    expect(sent("assignJob")).toHaveLength(0);
    expect(dialog()).toBeNull();
  });

  it("Given a drop fails, then the job is still in its place and a sentence says why", async () => {
    world.assign = () => failed("illegal_status_change", 409);
    await open();

    await drag("Nina Patel", "Chris");

    expect(groups()[0]).toEqual({ title: "Needs a tech", jobs: ["Nina Patel"] });
    expect(wordsOf(host)).toMatch(/changed|couldn't/i);
    expect(wordsOf(document.body)).not.toContain("sent to Chris");
  });

  it("Given the job is done, then it can't be dragged or changed in the row", async () => {
    await open();

    expect(row("Alice Wong").getAttribute("draggable")).toBeNull();
    expect(row("Alice Wong").querySelectorAll("button")).toHaveLength(1);
  });

  it("Given someone who may not assign, then nothing offers it", async () => {
    await open(OWNER.filter((one) => one !== "job.assign"));

    expect(wordsOf(host)).not.toMatch(/Assign|Drag a job/);
    expect(row("Nina Patel").getAttribute("draggable")).toBeNull();
  });
});

describe("Today in the new look: a quiet day and trouble", () => {
  it("Given no jobs ahead, then the mascot shows with the day's numbers; a job for tonight sends him away", async () => {
    world.jobs = [alice()];
    await open();
    expect(wordsOf(host)).toContain("New ones can still come in");
    expect(mascot()).not.toBeNull();
    expect(wordsOf(host)).toContain("1 of 1");

    world.jobs = [alice(), job("Late Night", "22:00")];
    await act(async () => window.dispatchEvent(new Event("focus")));
    await settle(12_000);

    expect(wordsOf(host)).not.toContain("New ones can still come in");
    expect(mascot()).toBeNull();
    expect(row("Late Night")).toBeDefined();
  });

  it("Given 00:00 passes while Today is open, then it is the next day with its jobs, and what was left open waits under Needs you", async () => {
    vi.setSystemTime(new Date(at("23:59")));
    world.jobs = [lucy(CHRIS)];
    await open();
    expect(wordsOf(host)).toContain("Monday, December 28");

    const next = job("Early Bird", "08:00", { scheduledAt: "2026-12-29T14:00:00Z" });
    world.parts = {
      day: "2026-12-29",
      openNow: [],
      today: [next],
      needsYou: [
        {
          reason: "not_closed",
          job: world.jobs[0] as BoardJob,
          jobs: 1,
          sinceDay: "2026-12-28",
          techName: "Chris Lane",
        },
      ],
      needsYouCount: 1,
    };
    await settle(12_000);

    expect(wordsOf(host)).toContain("Tuesday, December 29");
    expect(groups()).toEqual([{ title: "Needs a tech", jobs: ["Early Bird"] }]);
    expect(wordsOf(host)).toContain("From yesterday");
  });

  it("Given a day with no jobs at all, then the blue card, its numbers and every step still show (B953)", async () => {
    world.jobs = [];
    world.parts = { totals: { ...theBoard().totals, jobs: 0, bookedCents: 0, paidCents: 0 } };
    await open();

    const words = wordsOf(host);
    expect(words).toContain("No jobs today When a customer calls, press New job.");
    expect(words).toMatch(/jobs today 0 .*booked \$0 .*paid so far \$0/);
    expect(wordsOf(host.querySelector('[aria-label="Show only"]'))).toBe(
      "Needs a tech 0 Accepted 0 On the way 0 Arrived 0 Done 0",
    );
    // Nothing to show alone.
    expect(host.querySelectorAll('[aria-label="Show only"] button')).toHaveLength(0);
  });

  it("Given a day with no jobs, then the page adds no second New job, only the other things to do (B953)", async () => {
    world.jobs = [];
    await open();

    expect(pageButton("New job")).toBeUndefined();
    expect(wordsOf(host)).toContain("Ready for the next call");
    const links = [...host.querySelectorAll(".today-jobs a")].map((one) => [
      wordsOf(one),
      one.getAttribute("href"),
    ]);
    expect(links).toEqual([
      ["Open calendar", "/calendar"],
      ["Find a customer", "/customers"],
    ]);
  });

  it("Given a job from yesterday is still open and none is of today, then the steps and the empty card show too (B953)", async () => {
    world.jobs = [];
    world.parts = {
      totals: { ...theBoard().totals, jobs: 0 },
      needsYou: [
        {
          reason: "not_closed",
          job: lucy(CHRIS),
          jobs: 1,
          sinceDay: "2026-12-27",
          techName: "Chris Lane",
        },
      ],
      needsYouCount: 1,
    };
    await open();

    const words = wordsOf(host);
    expect(words).toContain("Done 0");
    expect(words.indexOf("From yesterday")).toBeLessThan(words.indexOf("Ready for the next call"));
  });

  it("Given who can't add a job or see customers, then an empty day asks for neither (B953)", async () => {
    world.jobs = [];
    await open(OWNER.filter((one) => one !== "job.create" && one !== "customer.view"));

    const words = wordsOf(host);
    expect(words).toContain("Nothing planned yet New jobs show here by themselves.");
    expect(words).not.toMatch(/press New job|Find a customer/);
  });

  it("Given a row, then a press anywhere on it opens the job, and its own button does not (B953)", async () => {
    await open();
    const opened = () => sent("getJobDetail").length;

    await press(pageButton("Dana. Change the tech of Grace Kim"));
    expect(opened()).toBe(0);
    await press(row("Alice Wong").querySelector("span") as HTMLElement);
    expect(opened()).toBeGreaterThan(0);
  });

  it("Given a job from yesterday is not closed, then it is under Needs you", async () => {
    const old = lucy(CHRIS);
    world.parts = {
      needsYou: [
        { reason: "not_closed", job: old, jobs: 1, sinceDay: "2026-12-27", techName: "Chris Lane" },
      ],
      needsYouCount: 1,
    };

    await open();

    expect(wordsOf(host)).toContain("From yesterday");
  });

  it("Given everyone's day can't be loaded, then the jobs still show and it can be tried again", async () => {
    world.calendar = () => failed("internal_error");
    await open();
    expect(wordsOf(team())).toContain("We couldn't load everyone's day.");
    expect(groups()).toHaveLength(5);

    world.calendar = null;
    await press(pageButton("Try again", team()));
    expect(wordsOf(team())).not.toContain("We couldn't load");
  });

  it("Given the day is loading, then it says so; a failed read has Try again; no connection keeps what showed", async () => {
    world.board = () => failed("internal_error");
    await open();
    expect(host.querySelector(".today-day")).toBeNull();

    world.board = null;
    await press(pageButton("Try again"));
    expect(row("Nina Patel")).toBeDefined();

    world.board = () => failed("internal_error");
    await settle(12_000);
    expect(row("Nina Patel")).toBeDefined();
    expect(wordsOf(host)).toContain("Couldn't refresh");
  });

  it.each([403, 404])(
    "Given the day is refused (%s) after it showed, then no job is left on the page",
    async (status) => {
      await open();
      expect(row("Nina Patel")).toBeDefined();

      world.board = () => failed(status === 403 ? "permission_denied" : "not_found", status);
      await act(async () => window.dispatchEvent(new Event("focus")));
      await settle(12_000);

      expect(wordsOf(host)).not.toContain("Nina Patel");
    },
  );
});

// B951: as the phone app's Today (design/v4/servlex-look/19-compare-phone-and-browser.webp).
describe("Today in a phone's window", () => {
  const wide = window.innerWidth;
  beforeEach(() => {
    window.innerWidth = 390;
    world.parts = {
      totals: {
        jobs: 5,
        done: 1,
        inProgress: 2,
        bookedCents: 157500,
        paidCents: 33500,
        techsOweCents: null,
        leftCents: 97700,
      },
    };
  });
  afterEach(() => {
    window.innerWidth = wide;
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("Given tax in what is left, when it is pressed, then it shows with the tax; a second press goes back", async () => {
    world.parts.totals = { ...world.parts.totals, leftWithTaxCents: 105400 } as never;
    await open();

    await act(async () => pageButton("Left for you, $977. See it with tax")?.click());
    const withTax = wordsOf(host);
    await act(async () => pageButton("Left, with tax, $1,054. See it without tax")?.click());

    expect(withTax).toContain("Left, with tax $1,054");
    expect(wordsOf(host)).toContain("Left for you $977");
  });

  it("Given jobs, then four counts and the money stand under the blue card, and no team or bar", async () => {
    await open();
    const words = wordsOf(host);

    expect(words.indexOf("Monday, December 28")).toBeLessThan(words.indexOf("Today"));
    expect(pageButton("Needs a tech, 1 job")).toBeTruthy();
    expect(pageButton("Under way, 2 jobs")).toBeTruthy();
    expect(words).toContain("Booked $1,575 Paid so far $335 Left for you $977");
    expect(words).not.toContain("paid so far");
    expect(team()).toBeNull();
  });

  it("Given no jobs, then the money shows with no counts, and the empty card (B953)", async () => {
    world.jobs = [];
    world.parts = { totals: { ...theBoard().totals, jobs: 0, bookedCents: 0, paidCents: 0 } };
    await open();

    const words = wordsOf(host);
    expect(words).toContain("Booked $0 Paid so far $0");
    expect(words).toContain("Ready for the next call");
    expect(pageButton("Done, 0 jobs")).toBeUndefined();
  });

  it("Given a row, then it says who, what and when as the phone app; one with no tech has Assign", async () => {
    await open();

    expect(wordsOf(row("Grace Kim"))).toBe(
      "Grace Kim Lockout, 18 Linden Ave, Springfield 1:00 PM Dana",
    );
    expect(wordsOf(row("Nina Patel"))).toMatch(/^Nina Patel 2:15 PM, Lockout Assign/);
    await press(pageButton("Assign Nina Patel", row("Nina Patel")));
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
  });

  it("Given the person's own next job, then its next step is the row's button", async () => {
    world.jobs = [nina(), grace(ME)];
    await open();

    await press(pageButton("On my way Grace Kim", row("Grace Kim")));
    expect(sent("moveJobStatus")).toHaveLength(1);
  });

  it("Given a count is pressed, then only its jobs show, or that there are none; again, all", async () => {
    world.jobs = [nina(), owen(), lucy()];
    await open();

    await press(pageButton("Under way, 2 jobs"));
    expect(row("Nina Patel")).toBeUndefined();
    expect(row("Lucy Hale")).toBeTruthy();
    await press(pageButton("Done, 0 jobs"));
    expect(wordsOf(host)).toContain("No jobs done yet Closed jobs come here");
    await press(pageButton("Done, 0 jobs"));
    expect(row("Nina Patel")).toBeTruthy();
  });

  it("Given Coming up is pressed, then a job planned for later has Do it now, as a swipe in the phone app", async () => {
    await open();
    expect(wordsOf(row("Grace Kim"))).not.toContain("Do it now");

    await press(pageButton("Coming up, 1 job"));
    expect(wordsOf(row("Grace Kim"))).toBe(
      "Grace Kim 1:00 PM, Dana, Lockout, 18 Linden Ave, Springfield Do it now",
    );
  });

  it("Given Today, then the counts, the money and the jobs come in that order, with no bar of steps", async () => {
    await open();
    const words = wordsOf(host);
    const places = ["Under way", "Booked", "Grace Kim"].map((one) => words.indexOf(one));

    expect(places).not.toContain(-1);
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    expect(pageButton("Accepted, 1 job")).toBeUndefined();
  });

  it("Given a business of one, then a job with a button still says its time, and there is no day by the hour", async () => {
    world.techs = [tech(ME)];
    world.jobs = [grace(ME)];
    await open();

    expect(wordsOf(row("Grace Kim"))).toMatch(
      /^Grace Kim 1:00 PM, 18 Linden Ave, Springfield On my way/,
    );
    expect(host.querySelector('[aria-label="Your day"]')).toBeNull();
  });

  it("Given the new look is off, then a phone's window keeps today's page", async () => {
    look.setting = "off";
    await open();

    expect(pageButton("Under way, 2 jobs")).toBeUndefined();
    expect(wordsOf(host)).not.toContain("Left for you");
  });
});
