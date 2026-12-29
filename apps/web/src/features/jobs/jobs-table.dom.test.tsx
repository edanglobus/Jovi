// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345): Totals and groups, Rows, Row buttons,
// Open a job, the cards and Permissions of a row. The whole page with its hooks in happy-dom; the
// API and the signed in person are fakes (test/jobs-page.fake.tsx, with the assumed markup).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/jobs-table.png.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  badgeIn,
  bands,
  button,
  CARLOS_PHONE,
  canceledJob,
  cell,
  designJobs,
  detailsOf,
  dialog,
  doneJob,
  failed,
  freeTechs,
  grace,
  host,
  inDialog,
  job,
  kevin,
  linda,
  lines,
  MIKE,
  NOW,
  named,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  pressEscape,
  rowOf,
  rows,
  STATUS_BADGES,
  STATUSES,
  sentTo,
  setUp,
  setWindowWidth,
  shown,
  tearDown,
  unpaidGrace,
  unpaidInvoice,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

type Row = ReturnType<typeof job>;

/** A job number as shown: built, never written, so the raw color check skips it. */
const jobNumber = (n: number) => `#${n}`;
const numberOf = (row: Row) => jobNumber(row.number);
/** The element that says exactly this in the row. */
const leaf = (row: Element, text: string) =>
  [...row.querySelectorAll<HTMLElement>("*")].filter((one) => words(one) === text).at(-1);
const isRed = (one: Element | undefined) => one?.closest('[class*="text-status-danger"]') != null;
/** One line cut with "…". */
const isCut = (one: Element | undefined) =>
  one?.classList.contains("truncate") ||
  ["overflow-hidden", "text-ellipsis", "whitespace-nowrap"].every((name) =>
    one?.classList.contains(name),
  );
const actionOf = (row: Element) => row.querySelector("td:last-child")?.querySelector("button, a");

/** Opens the page with only this job and gives its table row. */
async function showRow(one: Row) {
  api.table = () => page([one]);
  await openFresh(<JobsPage />);
  const [row] = rows();
  if (!row) throw new Error("No job row");
  return row;
}

beforeEach(setUp);
afterEach(tearDown);

describe("web Jobs v4 totals and groups", () => {
  it('Given the strip, then it is Jobs, Total, Paid, Unpaid, Still to do, with Paid green; given a window under 900 px, then the line is "8 jobs · $835 paid · $95 not paid"', async () => {
    api.table = () => page(designJobs());
    await open(<JobsPage />);

    const strip = [...host.querySelectorAll("dl > div")].map(lines);
    const paid = [...host.querySelectorAll("dd")].find((one) => words(one) === "$835.00");
    setWindowWidth(899);
    const small = lines(host);

    expect(strip).toEqual([
      ["Jobs", "8"],
      ["Total", "$1,530.00"],
      ["Paid", "$835.00"],
      ["Not paid", "$95.00"],
      ["Still to do", "$600.00"],
    ]);
    expect(paid?.className).toContain("text-money-positive");
    expect(small).toContain("8 jobs · $835 paid · $95 not paid");
    expect(host.querySelector("dl")).toBeNull();
  });

  it('Given the design\'s jobs, then the bands are Needs you, Still to do today, Done today and Yesterday, each with its count and money ("3 jobs · $565.00")', async () => {
    api.table = () => page(designJobs());

    await open(<JobsPage />);

    expect(bands()).toEqual([
      ["Needs you", "3 jobs · $565.00"],
      ["Still to do today", "1 job · $130.00"],
      ["Done today", "2 jobs · $425.00", "Show"],
      ["Yesterday", "2 jobs · $410.00"],
    ]);
    expect(rows().map((row) => cell(row, "job")[0])).toEqual([
      "Kevin Brooks",
      "Linda Park",
      "Grace Kim",
      "Omar Haddad",
      "Tom Becker",
      "Ana Lopez",
    ]);
  });

  it('Given no Needs you band and not all of today read, then today\'s band reads "Today"', async () => {
    api.table = () =>
      page([job(), canceledJob()], {
        groups: [
          { day: "2026-12-22", jobs: 2, totalCents: 0 },
          { day: "2026-12-21", jobs: 1, totalCents: 0 },
        ],
      });

    await open(<JobsPage />);

    expect(bands().map(([title]) => title)).toEqual(["Today", "Yesterday"]);
  });

  it('Given other days, then the band reads "Tomorrow", "Sat, Dec 19", or "Sat, Dec 20, 2025" for another year', async () => {
    api.table = () =>
      page([
        job({ start: "2026-12-23T16:00:00.000Z" }),
        doneJob({ start: "2026-12-19T16:00:00.000Z" }),
        doneJob({ start: "2025-12-20T16:00:00.000Z" }),
      ]);

    await open(<JobsPage />);

    expect(bands().map(([title]) => title)).toEqual([
      "Tomorrow",
      "Sat, Dec 19",
      "Sat, Dec 20, 2025",
    ]);
  });

  it("Given a group cut by the page, when the next page loads, then its rows join the same band, shown once, with the numbers of the whole group", async () => {
    const [first, second, old] = [
      doneJob(),
      doneJob({ customerName: "Sarah Miller" }),
      canceledJob(),
    ];
    const today = { day: "2026-12-22", jobs: 2, totalCents: 48_000 };
    const yesterday = { day: "2026-12-21", jobs: 1, totalCents: 0 };
    const totals = { jobs: 3 };
    api.table = (body) =>
      body.cursor === "c2"
        ? page([second, old], { groups: [today, yesterday], totals })
        : page([first], { groups: [today], totals, nextCursor: "c2" });
    await open(<JobsPage />);
    const before = bands();

    await press(button("Show older jobs"));

    expect(before).toEqual([["Today", "2 jobs · $480.00"]]);
    expect(bands().map(([title]) => title)).toEqual(["Done today", "Yesterday"]);
    expect(bands()[0]).toEqual(["Done today", "2 jobs · $480.00", "Show"]);
    await press(button("Show jobs done today"));
    const body = rowOf("James Carter").closest("tbody");
    expect(rowOf("Sarah Miller").closest("tbody")).toBe(body);
    expect(rowOf("Tom Becker").closest("tbody")).not.toBe(body);
  });
});

// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
describe("web Jobs, today in its parts", () => {
  const titles = () => bands().map(([title]) => title);

  it("Given a tech on the way, then Now is over Still to do today", async () => {
    api.table = () => page([job(), job({ customerName: "Rosa Diaz", status: "on_the_way" })]);

    await open(<JobsPage />);

    expect(titles()).toEqual(["Now", "Still to do today"]);
    expect(rows().map((row) => cell(row, "job")[0])).toEqual(["Rosa Diaz", "Omar Haddad"]);
  });

  it("Given Done today, then it is one line; when Show is pressed, its jobs show; when Hide is pressed, they are away", async () => {
    api.table = () => page(designJobs());
    await open(<JobsPage />);
    const closed = rows().length;

    await press(button("Show jobs done today"));
    const opened = rows().map((row) => cell(row, "job")[0]);
    await press(button("Hide jobs done today"));

    expect(closed).toBe(6);
    expect(opened).toHaveLength(8);
    expect(opened).toContain("James Carter");
    expect(rows()).toHaveLength(6);
  });

  it("Given a canceled job among today's done ones, then the band says so", async () => {
    api.table = () => page([doneJob(), job({ status: "canceled" })]);

    await open(<JobsPage />);

    expect(titles()).toEqual(["Done or canceled today"]);
  });

  it("Given only jobs done today, then they show and nothing hides them", async () => {
    api.table = () => page([doneJob()]);

    await open(<JobsPage />);

    expect(bands()).toEqual([["Done today", "1 job · $240.00"]]);
    expect(rows()).toHaveLength(1);
  });
});

describe("web Jobs v4 rows", () => {
  it(`Given a row, then it shows the customer over "Car key · 88 Elm St"; given no customer name, then "Car key · ${jobNumber(1042)}" over the address, and nothing under it when the address is null too`, async () => {
    const noName = kevin({ customerName: null });
    const nothing = kevin({ customerName: null, address: null });

    const full = cell(await showRow(kevin()), "job");
    const withAddress = cell(await showRow(noName), "job");
    const alone = cell(await showRow(nothing), "job");

    expect(full).toEqual(["Kevin Brooks", "Car key · 88 Elm St"]);
    expect(withAddress).toEqual([`Car key · ${numberOf(noName)}`, "88 Elm St"]);
    expect(alone).toEqual([`Car key · ${numberOf(nothing)}`]);
  });

  it('Given a late job, then its line is red "Today, 40 min late" from `lateSince`; at 65 minutes "1 h 5 min late", at 24 hours "1 day late"; on another day it starts with that day', async () => {
    // The start is an hour before `lateSince`, so a count from the start is wrong.
    const lateBy = (minutes: number) => {
      const since = Date.parse(NOW) - minutes * 60_000;
      return linda({
        start: new Date(since - 3_600_000).toISOString(),
        lateSince: new Date(since).toISOString(),
      });
    };

    const row = await showRow(lateBy(40));
    const late = cell(row, "when");
    const red = isRed(leaf(row, "Today, 40 min late"));
    const hour = cell(await showRow(lateBy(65)), "when")[1];
    const day = cell(await showRow(lateBy(24 * 60)), "when")[1];

    expect(late).toEqual(["12:30 PM", "Today, 40 min late"]);
    expect(red).toBe(true);
    expect(hour).toBe("Today, 1 h 5 min late");
    expect(day).toBe("Mon, Dec 21, 1 day late");
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B482). Carlos left at 9:24 AM for 9:00 PM.
  const early = () =>
    linda({ start: "2026-12-23T03:00:00.000Z", lateSince: "2026-12-22T15:24:00.000Z" });

  it('Given a job on the way for 4 h 46 min whose start is later, when the Jobs table shows it, then When says "On the way for 4 h 46 min", not in red, in the wide and the short line', async () => {
    const row = await showRow(early());
    const wide = cell(row, "when");
    const wideRed = isRed(leaf(row, "Today · On the way for 4 h 46 min"));
    setWindowWidth(899);
    await openFresh(<JobsPage />);

    const card = rowOf("Linda Park");
    const short = "9:00 PM · On the way for 4 h 46 min";

    expect(wide).toEqual(["9:00 PM", "Today · On the way for 4 h 46 min"]);
    expect(wideRed).toBe(false);
    expect(lines(card)).toContain(short);
    expect(isRed(leaf(card, short))).toBe(false);
  });

  it("Given the page stays open while the start passes, then the job says how late it is from its start, never the drive's time", async () => {
    // Starts in one minute.
    const row = await showRow(
      linda({ start: "2026-12-22T20:11:00.000Z", lateSince: "2026-12-22T15:24:00.000Z" }),
    );
    const before = cell(row, "when")[1];

    await wait(120_000);

    expect(before).toBe("Today · On the way for 4 h 46 min");
    expect(cell(rowOf("Linda Park"), "when")[1]).toBe("Today, 1 min late");
  });

  it('Given a late job, when the Jobs table shows it, then the status word stays and "40 min late" is a red note in When', async () => {
    const row = await showRow(linda());

    expect(cell(row, "status")).toEqual(["On the way"]);
    expect(isRed(leaf(row, "Today, 40 min late"))).toBe(true);
  });

  it("Given a job on the way for over 60 minutes before its start, when Jobs shows, then it stays in Needs you with its Call button", async () => {
    const row = await showRow(early());

    expect(bands().map(([title]) => title)).toEqual(["Needs you"]);
    expect(words(row.querySelector("td:last-child a"))).toBe("Call Carlos");
  });

  it('Given a job with no tech later today, then its line is "Today, in 50 min"; once its start has passed, "Today"', async () => {
    const soon = await showRow(kevin());
    const line = cell(soon, "when");
    const red = isRed(leaf(soon, "Today, in 50 min"));
    const later = cell(await showRow(kevin({ start: "2026-12-22T22:15:00.000Z" })), "when");
    const passed = cell(await showRow(kevin({ start: "2026-12-22T20:00:00.000Z" })), "when");

    expect(line).toEqual(["3:00 PM", "Today, in 50 min"]);
    expect(red).toBe(false);
    expect(later).toEqual(["4:15 PM", "Today, in 2 h 5 min"]);
    expect(passed).toEqual(["2:00 PM", "Today"]);
  });

  it("Given the page stays open a minute, then the minutes move on without a new ask", async () => {
    api.table = () => page([kevin(), linda()]);
    await open(<JobsPage />);
    const asked = api.asked.length;
    const before = rows().map((row) => cell(row, "when")[1]);

    await wait(60_000);

    expect(before).toEqual(["Today, in 50 min", "Today, 40 min late"]);
    expect(rows().map((row) => cell(row, "when")[1])).toEqual([
      "Today, in 49 min",
      "Today, 41 min late",
    ]);
    expect(api.asked).toHaveLength(asked);
  });

  it("Given a time that is another day in UTC or in the browser's zone, then the row shows the business's time, and its band the day", async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    // 9:30 PM in Chicago is Dec 23 in UTC and in Tokyo; 11:30 PM on Dec 18 is Dec 19 there.
    const tonight = await showRow(job({ start: "2026-12-23T03:30:00.000Z" }));
    const today = cell(tonight, "when");
    const friday = await showRow(doneJob({ start: "2026-12-19T05:30:00.000Z" }));

    expect(today).toEqual(["9:30 PM"]);
    expect(cell(friday, "when")).toEqual(["11:30 PM"]);
    expect(bands()).toEqual([["Fri, Dec 18", "1 job · $240.00"]]);
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it('Given a job in each status, when the Jobs table shows it, then it has its shared word and dot, and an urgent job adds "Urgent"', async () => {
    const seen: Record<string, ReturnType<typeof badgeIn>> = {};
    for (const status of STATUSES) {
      const row = await showRow(job({ status }));
      seen[status] = badgeIn(row.querySelectorAll("td")[3]);
    }
    const urgent = await showRow(job({ urgent: true }));

    expect(seen).toEqual(STATUS_BADGES);
    expect(words(urgent.querySelectorAll("td")[3])).toBe("Accepted · Urgent");
  });

  it('Given a tech, then the avatar and name show; a removed one reads "Removed person"; an open job with no tech "No tech yet"; a canceled one with no tech "—"', async () => {
    const withTech = await showRow(job());
    const avatar = withTech.querySelector('[role="img"]')?.textContent;
    const name = cell(withTech, "tech");
    const removed = cell(await showRow(job({ techName: null })), "tech");
    const none = cell(await showRow(kevin()), "tech");
    const closed = cell(await showRow(canceledJob({ techId: null, techName: null })), "tech");

    expect(avatar).toBe("DR");
    expect(name.at(-1)).toBe("Dani Reyes");
    expect(removed.at(-1)).toBe("Removed person");
    expect(none).toEqual(["No tech yet"]);
    expect(closed).toEqual(["—"]);
  });

  it('Given an open job with a quoted price, then "$150.00" alone; with none "—"; a done job its amount over "Paid", also $0.00; a canceled job "No charge"', async () => {
    const amountOf = async (one: Row) => cell(await showRow(one), "amount");

    expect(await amountOf(kevin())).toEqual(["$150.00"]);
    expect(await amountOf(kevin({ quotedPriceCents: null }))).toEqual(["—"]);
    expect(await amountOf(doneJob())).toEqual(["$240.00", "Paid"]);
    expect(await amountOf(doneJob({ amountCents: 0 }))).toEqual(["$0.00", "Paid"]);
    expect(await amountOf(canceledJob())).toEqual(["No charge"]);
  });

  it('Given a long name or address, then it stays on one line cut with "…"', async () => {
    const long = "Alexandra Montgomery-Williams of the Lakeshore Property Group";
    const row = await showRow(kevin({ customerName: long, address: `${long} Ave` }));

    for (const text of [long, `Car key · ${long} Ave`]) {
      const line = leaf(row, text);
      expect(line, text).toBeDefined();
      expect(isCut(line), text).toBe(true);
    }
  });
});

describe("web Jobs v4 row buttons", () => {
  /** Presses Assign tech on Kevin's row. */
  async function openAssign() {
    const one = kevin();
    api.answers.getFreeTechs = freeTechs;
    api.answers.getJobDetail = detailsOf([one]);
    const row = await showRow(one);
    await press(named(row, "Assign tech to Kevin Brooks"));
    return one;
  }

  it('Given a `no_tech` job and `job.assign`, then the row has Assign tech, named "Assign tech to Kevin Brooks"; when pressed, then the panel opens on that job with Who can take it (B374) and nothing is sent', async () => {
    const one = await openAssign();

    const action = named(rowOf("Kevin Brooks"), "Assign tech to Kevin Brooks");

    expect(words(action)).toBe("Assign tech");
    expect(assignTo("Dani")).toBeDefined();
    expect(sentTo("getFreeTechs").map(({ input }) => input.params)).toEqual([{ jobId: one.id }]);
    expect(sentTo("assignJob")).toEqual([]);
    expect(sentTo("sendOffers")).toEqual([]);
  });

  it("Given that panel, when Assign on a tech is pressed, then `assignJob` is sent once, the busy check works as before and the jobs are read again", async () => {
    const busy = () => document.querySelector('[role="alertdialog"]');
    api.answers.assignJob = ({ body }) =>
      body?.allowOverlap ? ok({ job: {}, techNotified: true }) : failed("tech_busy");
    const one = await openAssign();
    await press(assignTo("Mike"));
    const refused = sentTo("assignJob").length;
    const asked = api.asked.length;

    await press(named(busy() as Element, "Assign anyway"));

    expect(refused).toBe(1);
    expect(sentTo("assignJob").map(({ input }) => input)).toEqual([
      { params: { jobId: one.id }, body: { businessId: A, techId: MIKE } },
      { params: { jobId: one.id }, body: { businessId: A, techId: MIKE, allowOverlap: true } },
    ]);
    expect(busy()).toBeNull();
    expect(api.asked.length).toBeGreaterThan(asked);
  });

  // B374: Back is gone, the techs show in the job itself.
  it("Given that panel, then the job shows with the techs and nothing is sent", async () => {
    const one = await openAssign();

    const text = words(dialog());

    expect(words(dialog()?.querySelector("h2"))).toBe("Kevin Brooks");
    expect(text).toContain("Car key");
    expect(text).toContain(numberOf(one));
    expect(assignTo("Dani")).toBeDefined();
    expect(sentTo("assignJob")).toEqual([]);
  });

  it('Given a `late` or `not_closed` job with `techPhone`, then the row has "Call Carlos", a `tel:` link to it, and a click on it does not open the job; given no `techPhone`, then no button', async () => {
    for (const make of [linda, grace]) {
      const call = actionOf(await showRow(make())) as HTMLElement | null;
      await press(call);
      const opened = dialog();
      const without = actionOf(await showRow(make({ techPhone: null })));

      expect(call?.tagName).toBe("A");
      expect(words(call)).toBe("Call Carlos");
      expect(call?.getAttribute("href")).toBe(`tel:${CARLOS_PHONE}`);
      expect(opened).toBeNull();
      expect(without).toBeFalsy();
    }
  });

  it("Given a job with `needsYou` null and no unpaid invoice, then the row has no button; an unpaid done job has Mark paid", async () => {
    api.table = () => page(designJobs());
    await open(<JobsPage />);

    const actions = rows().map((row) => words(actionOf(row)));

    expect(actions).toEqual(["Assign tech", "Call Carlos", "Mark paid", "", "", ""]);
  });
});

describe("web Jobs v4 open a job", () => {
  beforeEach(() => {
    api.table = () => page([kevin(), linda()]);
  });
  const title = () => words(dialog()?.querySelector("h2"));
  const marked = () =>
    rows()
      .filter((row) => openButton(row)?.getAttribute("aria-current") === "true")
      .map((row) => cell(row, "job")[0]);

  it("Given a click on a row, or Enter on its open button, then today's job drawer opens for it and the row is marked", async () => {
    await open(<JobsPage />);

    await press(rowOf("Kevin Brooks"));
    const clicked = { title: title(), marked: marked() };
    await press(inDialog("Close"));
    // Enter on a button is a click; happy-dom does not turn the key into one.
    await press(openButton(rowOf("Linda Park")));

    expect(clicked.title).toBe("Kevin Brooks");
    expect(clicked.marked).toEqual(["Kevin Brooks"]);
    expect(title()).toBe("Linda Park");
    expect(marked()).toEqual(["Linda Park"]);
  });

  it("Given the drawer is open, when Escape or x is pressed, then it closes and the focus is back on the row's open button", async () => {
    await open(<JobsPage />);

    openButton(rowOf("Linda Park"))?.focus();
    await press(openButton(rowOf("Linda Park")));
    const opened = dialog() !== null;
    await pressEscape();
    const afterEscape = { open: dialog() !== null, focus: document.activeElement };
    await press(rowOf("Kevin Brooks"));
    await press(inDialog("Close"));

    expect(opened).toBe(true);
    expect(afterEscape.open).toBe(false);
    expect(afterEscape.focus).toBe(openButton(rowOf("Linda Park")));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(openButton(rowOf("Kevin Brooks")));
  });

  it("Given the drawer is open, when another row is clicked, then that job shows", async () => {
    await open(<JobsPage />);
    await press(rowOf("Kevin Brooks"));

    await press(rowOf("Linda Park"));

    expect(title()).toBe("Linda Park");
    expect(marked()).toEqual(["Linda Park"]);
    // The focus went into the drawer again, so Escape closes it and goes back to Linda's row.
    expect(dialog()?.contains(document.activeElement)).toBe(true);
    await pressEscape();
    expect(document.activeElement).toBe(openButton(rowOf("Linda Park")));
  });
});

describe("web Jobs v4 cards", () => {
  it('Given 899 px, then each group is a card with the customer, amount, "3:00 PM · in 50 min" (red "1:30 PM · 40 min late"; the day when it is not today), status and the same row button', async () => {
    api.table = () => page(designJobs());
    setWindowWidth(899);
    await open(<JobsPage />);
    await press(button("Show jobs done today"));

    const cards = [...host.querySelectorAll("section")].filter((one) => one.querySelector("li"));
    const kevins = lines(rowOf("Kevin Brooks"));

    expect(host.querySelector("table")).toBeNull();
    expect(cards.map((one) => one.getAttribute("aria-label"))).toEqual([
      "Needs you",
      "Still to do today",
      "Done today",
      "Yesterday",
    ]);
    for (const text of ["Car key · 88 Elm St", "$150.00", "3:00 PM · in 50 min", "Assign tech"]) {
      expect(kevins).toContain(text);
    }
    expect(words(rowOf("Kevin Brooks"))).toContain("Needs a tech");
    expect(isRed(leaf(rowOf("Linda Park"), "1:30 PM · 40 min late"))).toBe(true);
    expect(words(rowOf("Linda Park").querySelector("a"))).toBe("Call Carlos");
    expect(lines(rowOf("Grace Kim"))).toContain("2:00 PM · Sat, Dec 19");
    expect(lines(rowOf("James Carter"))).toContain("9:00 AM");
    expect(lines(rowOf("Tom Becker"))).toContain("11:00 AM · Mon, Dec 21");
  });
});

describe("web Jobs v4 permissions", () => {
  it("Given no `job.assign`, then no row has Assign tech", async () => {
    auth.businesses = { [A]: OWNER.filter((action) => action !== "job.assign") };
    api.table = () => page([kevin(), linda()]);

    await open(<JobsPage />);

    expect(rows().map((row) => words(actionOf(row)))).toEqual(["", "Call Carlos"]);
  });

  it("Given `customerName` and `address` null (no `customer.view`), then the row shows the job type and number only", async () => {
    auth.businesses = { [A]: ["job.view_all"] };
    const hidden = job({ customerName: null, address: null });

    const row = await showRow(hidden);

    expect(cell(row, "job")).toEqual([`Rekey, 2 locks · ${numberOf(hidden)}`]);
  });

  it('Given two businesses with `job.view_all`, then only the first is asked, as before; given none, then "No access to jobs" and nothing is asked', async () => {
    auth.businesses = { [B]: ["job.view_all"], [A]: ["job.view_all"] };
    await open(<JobsPage />);
    const asked = api.asked.map((body) => body.businessId);
    api.sent.length = 0;
    auth.businesses = { [A]: ["job.view_own"] };

    await openFresh(<JobsPage />);

    expect(asked).toEqual([A]);
    expect(shown()).toContain("No access to jobs");
    expect(api.sent).toEqual([]);
  });
});

// B738: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
describe("a done job's amount with tax", () => {
  const amountOf = async (one: Row) => cell(await showRow(one), "amount");

  it("W9. Given a done row with tax in Jobs, then it shows $108.00 and Paid; an open row its quote, an unpaid one its invoice total", async () => {
    const done = await amountOf(doneJob({ amountCents: 10_000, taxCents: 800 }));
    const open = await amountOf(kevin({ taxCents: null }));
    const unpaid = await amountOf(
      unpaidGrace({ taxCents: 760, unpaidInvoice: unpaidInvoice(10_260) }),
    );

    expect(done).toEqual(["$108.00", "Paid"]);
    expect(open).toEqual(["$150.00"]);
    expect(unpaid).toEqual(["$102.60", "Not paid"]);
  });

  it("W15. Given `taxCents` 0, null or left out, then a done row in Jobs reads exactly as today", async () => {
    const seen = [];
    for (const tax of [{ taxCents: 0 }, { taxCents: null }, {}]) {
      seen.push(await amountOf(doneJob({ amountCents: 10_000, ...tax })));
    }

    expect(seen).toEqual(Array(3).fill(["$100.00", "Paid"]));
  });
});
