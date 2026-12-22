// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2: This month, Technician
// payroll, Exports, states and layout, Permissions). The pages with their hooks in happy-dom, on a
// small test router. No network: the API and the signed in person are fakes. The fake file says
// which markup is assumed. History and Compare: history-compare-v4.dom.test.tsx.
import { PRODUCT_NAME } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  BEA,
  banner,
  breakdownsValue,
  button,
  card,
  cardRows,
  cells,
  changeBusinesses,
  DANI,
  downloads,
  emptyHistory,
  endPage,
  failed,
  freshPage,
  goOffline,
  goOnline,
  heard,
  holding,
  isAbove,
  isSecondary,
  key,
  LOCKOUT,
  linkNamed,
  menu,
  menuButtons,
  menuItem,
  menuItems,
  monthValue,
  names,
  never,
  news,
  ok,
  openButton,
  openPage,
  payroll,
  payValue,
  picked,
  press,
  REKEY,
  read,
  reload,
  rowIn,
  sentTo,
  shown,
  signIn,
  startPage,
  stat,
  strip,
  table,
  tableRow,
  tableRows,
  texts,
  title,
  url,
  words,
} from "../../../test/insights-page.fake";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const PAGES = { month: InsightsPage, history: ArchivePage, compare: ComparePage, LinkProvider };
const HISTORY = "/insights/history";
const COMPARE = "/insights/compare?month=2026-11&with=2025-11";
const open = (at = "/insights") => openPage(PAGES, at);

const NUMBERS = ["Revenue", "Business profit", "Jobs", "Avg. ticket", "Cancel rate"];
const BREAKDOWNS = [
  "6-month revenue",
  "Profit by job type",
  "By technician",
  "By payment method",
  "By lead source",
  "By weekday",
  "By hour",
];
const exportButton = () =>
  button("Export to Excel") ?? button("Exporting…") ?? button("Building file…");
const payrollButton = () =>
  button("Export payroll", payroll()) ?? button("Exporting…", payroll() ?? undefined);
const isOff = (one: HTMLButtonElement | undefined) => one?.disabled;

beforeEach(startPage);
afterEach(endPage);

describe("this month in v4", () => {
  it("Given a month, then the strip shows Revenue, Business profit, Jobs, Avg. ticket and Cancel rate with the values and change lines of before", async () => {
    await open();

    const labels = [...(strip()?.querySelectorAll("dt") ?? [])].map(words);
    expect(labels).toEqual(NUMBERS);
    expect(NUMBERS.map((label) => stat(label, strip()))).toEqual([
      ["$18,420", "↑ 12% vs Oct"],
      ["$9,870", "Same as Oct"],
      ["142", "↓ 8"],
      ["$130"],
      ["4.2%", "↓ 1.7 pt"],
    ]);
  });

  it('Given good and bad news, then a change line is green or red; "Same as Oct" is gray; no value to compare, no line', async () => {
    await open();

    const line = (text: string) => news(holding(text, strip()));
    expect(line("↑ 12% vs Oct")).toBe("good");
    // Fewer canceled jobs is good news.
    expect(line("↓ 1.7 pt")).toBe("good");
    expect(line("↓ 8")).toBe("bad");
    expect(line("Same as Oct")).toBe("none");
    expect(stat("Avg. ticket", strip())).toEqual(["$130"]);
  });

  it("Given highlights, then the Highlights card has a row each, in the API's order, and See jobs opens the same `/jobs` link as before; given none, no card", async () => {
    await open();
    const rows = cardRows("Highlights").map((row) => read(row).replace(/ See jobs$/, ""));
    const links = cardRows("Highlights").map((row) => row.querySelector("a"));
    const opens = links.map((one) => [words(one as Element), one?.getAttribute("href")]);
    api.answers.getMonthBreakdowns = () => ok({ ...breakdownsValue("2026-11"), highlights: [] });

    await reload();

    expect(rows).toEqual([
      "Rekey was 38% of profit $4,210 from 54 jobs",
      "Cash was 75% of payments $7,500 collected by techs",
      "Dani brought in 41% of revenue $7,540 from 58 jobs",
      "September is your best month in 6 $20,000 revenue",
    ]);
    expect(opens).toEqual([
      ["See jobs", `/jobs?month=2026-11&jobType=${REKEY}`],
      ["See jobs", "/jobs?month=2026-11&payment=cash"],
      ["See jobs", `/jobs?month=2026-11&tech=${DANI}`],
      ["See jobs", "/jobs?month=2026-09"],
    ]);
    expect(card("6-month revenue")).toBeDefined();
    expect(shown()).not.toContain("Highlights");
  });

  it("Given the month button is pressed, then the menu offers the same 12 months with the shown one marked, works with arrow keys and Escape, and a pick changes the URL as before", async () => {
    await open();
    const [month] = menuButtons();
    month?.focus();
    await press(month);
    const offered = menuItems().map(words);
    const marked = menuItems()
      .filter((one) => one.getAttribute("aria-checked") === "true")
      .map(words);
    await key("ArrowDown");
    const first = document.activeElement;
    await key("ArrowDown");
    const second = document.activeElement;
    await key("Escape");
    const closed = [menu(), document.activeElement === month, url()];

    await press(month);
    await press(menuItem("October 2026"));

    expect(offered).toHaveLength(12);
    expect([offered[0], offered[11]]).toEqual(["November 2026", "December 2025"]);
    expect(marked).toEqual(["November 2026"]);
    expect(first?.getAttribute("role")).toBe("menuitemradio");
    expect(second?.getAttribute("role")).toBe("menuitemradio");
    expect(second).not.toBe(first);
    expect(closed).toEqual([null, true, "/insights"]);
    expect(isSecondary(month)).toBe(true);
    expect(url()).toBe("/insights?month=2026-10");
    expect(title()).toBe("October 2026");
  });

  it("Given breakdowns, then the seven cards show in the same order with the same titles, rows, amounts and subtitles", async () => {
    await open();

    const titles = [...document.querySelectorAll("h2")].map(words);
    expect(titles.filter((one) => BREAKDOWNS.includes(one))).toEqual(BREAKDOWNS);
    const lines = {
      "6-month revenue": "September is your best month",
      "Profit by job type": "After parts and tech share",
      "By technician": "Revenue from jobs each tech closed",
      "By payment method": "Cash was 75% of payments",
      "By lead source": "Google brought the most money",
      "By weekday": "Saturday paid the most",
      "By hour": "Most jobs start 9 to 11 AM",
    };
    for (const [name, line] of Object.entries(lines)) {
      expect(texts(card(name)).slice(0, 2), name).toEqual([name, line]);
    }
    const rows = (name: string) => cardRows(name).map(read);
    expect(rows("Profit by job type")).toEqual(["Rekey $4,210", "Lockout $2,105"]);
    // The API's order, not the highest first.
    expect(rows("By technician")).toEqual([
      "Bea 30 jobs $3,000",
      "Dani 58 jobs $7,540",
      "Unassigned 1 job $100",
    ]);
    expect(rows("By payment method")).toEqual(["Cash · 75% $7,500", "Not set · 25% $2,500"]);
    expect(rows("By lead source")).toEqual(["Google $6,980", "Not set $200"]);
    const labels = (name: string, all: string[]) =>
      all.filter((label) => holding(label, card(name)));
    const months = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const hours = ["8a", "9a", "10a", "11a", "12p", "1p", "2p", "3p", "4p", "5p", "6p", "7p"];
    expect(labels("6-month revenue", months)).toEqual(months);
    expect(labels("By weekday", days)).toEqual(days);
    expect(labels("By hour", hours)).toEqual(hours);
  });

  it('Given a bar, row or column with a value, then it is a link with the same href and name as before; "Not set" and no tech stay plain', async () => {
    await open();

    const linksOf = (name: string) =>
      [...(card(name)?.querySelectorAll("a") ?? [])].map((one) => [
        one.getAttribute("aria-label"),
        one.getAttribute("href"),
      ]);
    expect(linksOf("6-month revenue")).toHaveLength(6);
    expect(linksOf("6-month revenue")[0]).toEqual([
      "Open done jobs, June 2026",
      "/jobs?month=2026-06",
    ]);
    expect(linksOf("Profit by job type")).toEqual([
      ["Open Rekey jobs, November 2026", `/jobs?month=2026-11&jobType=${REKEY}`],
      ["Open Lockout jobs, November 2026", `/jobs?month=2026-11&jobType=${LOCKOUT}`],
    ]);
    expect(linksOf("By technician")).toEqual([
      ["Open Bea jobs, November 2026", `/jobs?month=2026-11&tech=${BEA}`],
      ["Open Dani jobs, November 2026", `/jobs?month=2026-11&tech=${DANI}`],
    ]);
    expect(linksOf("By payment method")).toEqual([
      ["Open Cash jobs, November 2026", "/jobs?month=2026-11&payment=cash"],
    ]);
    expect(linksOf("By lead source")).toEqual([
      ["Open Google jobs, November 2026", "/jobs?month=2026-11&source=google"],
    ]);
    expect(linksOf("By weekday")).toHaveLength(7);
    expect(linksOf("By weekday")[5]).toEqual([
      "Open Saturday jobs, November 2026",
      "/jobs?month=2026-11&weekday=6",
    ]);
    expect(linksOf("By hour")).toHaveLength(12);
    expect(linksOf("By hour")[1]).toEqual([
      "Open 9 to 10 AM jobs, November 2026",
      "/jobs?month=2026-11&hour=9",
    ]);
    expect(rowIn("By payment method", "Not set · 25%")?.querySelector("a")).toBeNull();
    expect(rowIn("By technician", "Unassigned")?.querySelector("a")).toBeNull();
    // Through the router, not a new page load.
    await press(linkNamed("Open Google jobs, November 2026"));
    expect(url()).toBe("/jobs?month=2026-11&source=google");
  });

  it("Given a column chart, then only the top (or asked) bar is ink, and each bar's words can be read by a screen reader", async () => {
    await open();

    const ink = (name: string) =>
      [...(card(name)?.querySelectorAll('[class~="bg-text-primary"]') ?? [])].map((one) =>
        one.closest("a")?.getAttribute("aria-label"),
      );
    // The asked month, though September made more.
    expect(ink("6-month revenue")).toEqual(["Open done jobs, November 2026"]);
    expect(ink("By weekday")).toEqual(["Open Saturday jobs, November 2026"]);
    expect(ink("By hour")).toEqual(["Open 9 to 10 AM jobs, November 2026"]);
    const said = (name: string) => heard(card(name)).join(" | ");
    for (const amount of ["$9,210", "$12,100", "$13,900", "$20,000", "$16,446", "$18,420"]) {
      expect(said("6-month revenue")).toContain(amount);
    }
    expect(said("By weekday")).toContain("Mon · $1,000 · 3 jobs");
    expect(said("By weekday")).toContain("Sat · $4,210 · 9 jobs");
    expect(said("By hour")).toContain("9a · $500 · 5 jobs");
  });

  it("Given the breakdowns are loading or failed, then only their place says so, with Try again", async () => {
    api.answers.getMonthBreakdowns = never;
    await open();
    const loading = {
      skeletons: document.querySelectorAll('[data-skeleton="card"]').length,
      revenue: stat("Revenue", strip())?.[0],
      payroll: tableRow("Dani") !== undefined,
    };
    api.answers.getMonthBreakdowns = () => failed("internal");
    freshPage();
    await open();
    const failedText = shown();
    const revenue = stat("Revenue", strip())?.[0];
    const pay = tableRow("Dani");
    delete api.answers.getMonthBreakdowns;

    await press(button("Try again"));

    expect(loading).toEqual({ skeletons: 3, revenue: "$18,420", payroll: true });
    expect(failedText).toContain("Breakdowns couldn't load");
    expect(failedText).not.toContain("6-month revenue");
    expect(failedText).not.toContain("Reports couldn't load");
    expect([revenue, pay !== undefined]).toEqual(["$18,420", true]);
    expect(card("6-month revenue")).toBeDefined();
    expect(shown()).not.toContain("Breakdowns couldn't load");
  });
});

describe("technician payroll in v4", () => {
  it("Given tech pay, then the table has a row per tech in the API's order, and the strip shows the API's total for Jobs, Revenue, Parts paid back and Tech share; nothing is added up in the app", async () => {
    await open();

    expect(tableRows().map(cells)).toEqual([
      ["Bea", "1", "$40.00", "$50.00", "−$3.50"],
      ["Dani", "58", "$36,240.00", "$120.00", "$3,344.00"],
    ]);
    // Not the sum of the two rows.
    const total = ["Jobs", "Revenue", "Parts paid back", "Tech share"].map((label) =>
      stat(label, payroll()),
    );
    expect(total).toEqual([["1,300"], ["$79,280.00"], ["$200.00"], ["$13,549.00"]]);
  });

  it('Given a share of -350, then the row reads "−$3.50"', async () => {
    await open();

    expect(tableRows()).toHaveLength(2);
    expect(cells(tableRow("Bea")).at(-1)).toBe("−$3.50");
  });

  it("Given Export payroll is pressed, then `exportTechPay` gets the same month and business as before; given no tech line, offline or an export running, then the button is off", async () => {
    await open("/insights?month=2026-10");
    const looks = isSecondary(payrollButton());
    await press(payrollButton());
    const asked = sentTo("exportTechPay");
    api.answers.exportTechPay = never;
    await press(payrollButton());
    const running = [words(payrollButton() as Element), isOff(payrollButton())];
    freshPage();
    await open();
    await goOffline();
    const offline = isOff(payrollButton());
    await goOnline();
    api.answers.getTechPay = () => ok({ ...payValue("2026-11"), techs: [] });
    freshPage();

    await open();

    expect(looks).toBe(true);
    expect(asked).toEqual([{ businessId: A, month: "2026-10" }]);
    expect(downloads).toEqual([`${PRODUCT_NAME} · Tech pay · Oct 2026.xlsx`]);
    expect(running).toEqual(["Exporting…", true]);
    expect(offline).toBe(true);
    expect(isOff(payrollButton())).toBe(true);
  });

  it("Given loading, failed or no tech pay, then the card keeps its title with the same words as before", async () => {
    const name = "Monthly technician payroll";
    const line =
      "November 2026 · Each tech's share from the percent split, after parts are paid back";
    const head = () => texts(card(name)).slice(0, 2);
    api.answers.getTechPay = never;
    await open();
    const loading = [head(), card(name)?.querySelector('[data-skeleton="row"]') !== null];
    api.answers.getTechPay = () => failed("internal");
    freshPage();
    await open();
    const failedCard = [head(), read(card(name)).includes("Tech pay couldn't load")];
    const again = button("Try again", card(name));
    api.answers.getTechPay = () => ok({ ...payValue("2026-11"), techs: [] });

    await press(again);

    expect(loading).toEqual([[name, line], true]);
    expect(failedCard).toEqual([[name, line], true]);
    expect(head()).toEqual([name, line]);
    expect(read(card(name))).toContain("No tech pay this month");
    expect(table()).toBeUndefined();
  });
});

describe("insights exports in v4", () => {
  const NOVEMBER = {
    businessId: A,
    from: "2026-11-01T05:00:00.000Z",
    to: "2026-12-01T06:00:00.000Z",
    statuses: ["done", "canceled"],
  };
  const YEAR = { ...NOVEMBER, from: "2026-01-01T06:00:00.000Z", to: "2027-01-01T06:00:00.000Z" };
  const BOTH = { businessId: A, month: "2026-11", with: "2025-11" };

  it.each([
    [
      "This month",
      "/insights",
      "exportJobs",
      NOVEMBER,
      `${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx`,
    ],
    ["History", HISTORY, "exportJobs", YEAR, `${PRODUCT_NAME} · 2026 · 142 jobs.xlsx`],
    [
      "Compare",
      COMPARE,
      "exportCompare",
      BOTH,
      `${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 142 jobs.xlsx`,
    ],
  ])(
    'Given Export to Excel on each page, then what is asked, the file, "Exporting…", "Building file…" and each banner are as before: %s',
    async (_page, at, route, asked, file) => {
      await open(at);
      const looks = isSecondary(exportButton());
      await press(exportButton());
      const done = banner("Downloaded 142 jobs · $18,420.00") !== undefined;
      const files = [...downloads];
      api.answers[route] = () => failed("internal");
      await press(exportButton());
      const failedBanner = banner("Export failed");
      api.answers[route] = never;

      await press(button("Try again", failedBanner));

      expect(looks).toBe(true);
      expect(done).toBe(true);
      expect(files).toEqual([file]);
      expect(sentTo(route)).toEqual([asked, asked, asked]);
      expect(failedBanner).toBeDefined();
      expect([words(exportButton() as Element), isOff(exportButton())]).toEqual([
        "Exporting…",
        true,
      ]);
      if (route === "exportCompare") return;

      // Above 2,000 jobs the file is queued; Compare has no queue.
      api.answers.searchJobs = () =>
        ok({
          items: [],
          nextCursor: "next",
          totals: [{ businessId: A, jobs: 2480, amountCents: 1 }],
        });
      freshPage();
      await open(at);
      await press(exportButton());
      expect(sentTo("queueJobsExport")).toMatchObject([asked]);
      expect([words(exportButton() as Element), isOff(exportButton())]).toEqual([
        "Building file…",
        true,
      ]);
      expect(banner("Building your Excel file")).toBeDefined();
    },
  );
});

describe("insights states and layout in v4", () => {
  /** The first number part of each page: held numbers stay under the banners. */
  const HELD = {
    month: () => strip(),
    history: () => (openButton(tableRow("November 2026")) ? table() : undefined),
    compare: () => card("Difference"),
  };

  it.each([
    ["This month", "/insights", "getMonthInsights", HELD.month],
    ["History", HISTORY, "listHistoryMonths", HELD.history],
    ["Compare", COMPARE, "getMonthInsights", HELD.compare],
  ])(
    "Given loading, error, empty, offline, a failed reload or no access on each page, then it shows what it showed before, in the same words: %s",
    async (page, at, route, held) => {
      api.answers[route] = never;
      await open(at);
      expect(shown(), "loading").toContain("Calculating revenue…");
      expect(document.querySelector("[data-skeleton]"), "loading").not.toBeNull();

      api.answers[route] = () => failed("internal");
      freshPage();
      await open(at);
      expect(shown(), "error").toContain("Reports couldn't load");
      delete api.answers[route];
      await press(button("Try again"));
      expect(held(), "after Try again").toBeDefined();
      expect(shown()).toContain("$18,420");

      await goOffline();
      expect(isAbove(banner("You're offline"), held()), "offline").toBe(true);
      expect(shown(), "offline").toContain("$18,420");
      await goOnline();
      api.answers[route] = () => failed("internal");
      await reload();
      expect(isAbove(banner("Couldn't refresh"), held()), "stale").toBe(true);
      expect(shown(), "stale").toContain("You're seeing the numbers from before.");
      expect(shown(), "stale").toContain("$18,420");

      const none = { revenueCents: 0, jobsDone: 0, jobsCanceled: 0, averageCents: null };
      api.answers[route] = () =>
        ok(page === "History" ? emptyHistory() : monthValue("2026-11", none));
      freshPage();
      await open(at);
      if (page === "Compare") {
        // No empty state: a month with no jobs shows its zeros.
        expect(read(rowIn("November 2026", "Revenue")), "empty").toBe("Revenue $0");
      } else {
        expect(shown(), "empty").toContain("No collected revenue in this period");
        expect(held(), "empty").toBeUndefined();
      }
      if (page === "This month") {
        await press(button("Change date range"));
        expect(menuItems(), "Change date range opens the menu").toHaveLength(12);
      }

      signIn({ [A]: ["job.view_all"] });
      freshPage();
      await open(at);
      expect(shown(), "no access").toContain("No access to insights");
    },
  );

  it("Given 899 px, then the payroll and History tables show as cards with every value named", async () => {
    stubWindowWidth(899);
    await open();
    const cardOf = (name: string, within: ParentNode | undefined = document) =>
      read([...(within?.querySelectorAll("li") ?? [])].find((one) => texts(one).includes(name)));
    const monthTable = table();
    const dani = cardOf("Dani", payroll());
    const total = read(payroll());
    freshPage();

    await open(HISTORY);

    expect([monthTable, table()]).toEqual([undefined, undefined]);
    const pay = { Jobs: "58", Revenue: "$36,240.00", "Parts paid back": "$120.00" };
    for (const [label, value] of Object.entries({ ...pay, "Tech share": "$3,344.00" })) {
      expect(names(dani, label, value), `${label} in "${dani}"`).toBe(true);
    }
    expect(total).toContain("$13,549.00");
    const november = cardOf("November 2026");
    const month = { Revenue: "$18,420", Profit: "$9,870", Jobs: "142", "Avg. ticket": "$130" };
    for (const [label, value] of Object.entries({ ...month, "vs prev.": "↑ 12%" })) {
      expect(names(november, label, value), `${label} in "${november}"`).toBe(true);
    }
    expect(november).toContain("Closed");
  });
});

describe("insights permissions in v4", () => {
  it.each([
    ["This month", "/insights", () => stat("Revenue", strip())?.[0]],
    ["History", HISTORY, () => picked()[0]],
    ["Compare", COMPARE, () => rowIn("Difference", "Revenue") && "Difference"],
  ])(
    'Given no `analytics.view_all`, then "No access to insights" shows and nothing is asked: %s',
    async (_page, at, held) => {
      await open(at);
      // First that the page shows with access, so "nothing is asked" is not true by accident.
      const withAccess = held();
      api.sent.length = 0;
      signIn({ [A]: ["job.view_all", "export.run"] });
      freshPage();

      await open(at);

      expect(withAccess).toBeDefined();
      expect(shown()).toContain("No access to insights");
      expect(exportButton()).toBeUndefined();
      expect(api.sent).toEqual([]);
    },
  );

  it("Given no `export.run`, then no export button; given `export.run` with no `job.view_all`, then only Export payroll", async () => {
    await open();
    const owner = [isSecondary(exportButton()), isSecondary(payrollButton())];
    const seen: unknown[] = [];

    for (const actions of [
      ["analytics.view_all", "job.view_all"],
      ["analytics.view_all", "export.run"],
    ]) {
      signIn({ [A]: actions });
      freshPage();
      await open();
      const onMonth = [
        tableRow("Dani") !== undefined,
        exportButton() !== undefined,
        payrollButton() !== undefined,
      ];
      const others: boolean[] = [];
      for (const at of [HISTORY, COMPARE]) {
        freshPage();
        await open(at);
        others.push(exportButton() !== undefined);
      }
      seen.push([onMonth, others]);
    }

    expect(owner).toEqual([true, true]);
    expect(seen).toEqual([
      [
        [true, false, false],
        [false, false],
      ],
      [
        [true, false, true],
        [false, false],
      ],
    ]);
  });

  it("Given the business changes, then no number, name or export banner of the first shows", async () => {
    await open();
    await press(exportButton());
    await press(payrollButton());
    const before = [
      stat("Revenue", strip())?.[0],
      rowIn("By technician", "Dani") !== undefined,
      tableRow("Dani") !== undefined,
      banner("Downloaded 142 jobs") !== undefined,
      banner("Downloaded tech pay") !== undefined,
    ];
    for (const route of ["getMonthInsights", "getMonthBreakdowns", "getTechPay"]) {
      api.answers[route] = never;
    }

    await changeBusinesses({ [B]: ["analytics.view_all", "job.view_all", "export.run"] });

    expect(before).toEqual(["$18,420", true, true, true, true]);
    expect(sentTo("getMonthInsights").at(-1)).toEqual({ businessId: B });
    for (const old of ["$18,420", "$3,344.00", "Dani", "Bea", "Rekey", "Downloaded"]) {
      expect(shown()).not.toContain(old);
    }
    expect(shown()).toContain("Calculating revenue…");
  });
});
