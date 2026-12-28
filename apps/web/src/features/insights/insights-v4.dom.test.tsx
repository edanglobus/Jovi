// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2: Technician payroll, Exports,
// states and layout, Permissions). What This month shows since B460: owner-insights.dom.test.tsx. The pages with their hooks in happy-dom, on a
// small test router. No network: the API and the signed in person are fakes. The fake file says
// which markup is assumed. History and Compare: history-compare-v4.dom.test.tsx.
import { PRODUCT_NAME } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  banner,
  button,
  card,
  cells,
  changeBusinesses,
  compared,
  downloads,
  emptyHistory,
  endPage,
  failed,
  freshPage,
  goOffline,
  goOnline,
  isAbove,
  isSecondary,
  key,
  menu,
  menuButtons,
  menuItem,
  menuItems,
  monthValue,
  names,
  never,
  number,
  ok,
  openButton,
  openPage,
  payroll,
  payValue,
  picked,
  press,
  read,
  reload,
  sentTo,
  shown,
  shownMonth,
  signIn,
  startPage,
  stat,
  strip,
  table,
  tableRow,
  tableRows,
  texts,
  topicRow,
  url,
  words,
} from "../../../test/insights-page.fake";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { finishedValue, numbersOf } from "../../../test/owner-insights.fake";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const PAGES = { month: InsightsPage, history: ArchivePage, compare: ComparePage, LinkProvider };
const HISTORY = "/insights/history";
const COMPARE = "/insights/compare?month=2026-11&with=2025-11";
const open = (at = "/insights") => openPage(PAGES, at);

const exportButton = () =>
  button("Export to Excel") ?? button("Exporting…") ?? button("Building file…");
const payrollButton = () =>
  button("Export payroll", payroll()) ?? button("Exporting…", payroll() ?? undefined);
const isOff = (one: HTMLButtonElement | undefined) => one?.disabled;

beforeEach(startPage);
afterEach(endPage);

describe("this month in v4", () => {
  it("Given the month button is pressed, then the menu offers the same 12 months with the shown one marked, and works with arrow keys and Escape", async () => {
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

    expect(offered).toHaveLength(12);
    expect([offered[0], offered[11]]).toEqual(["November 2026", "December 2025"]);
    expect(marked).toEqual(["November 2026"]);
    expect(first?.getAttribute("role")).toBe("menuitemradio");
    expect(second?.getAttribute("role")).toBe("menuitemradio");
    expect(second).not.toBe(first);
    expect([menu(), document.activeElement === month, url()]).toEqual([null, true, "/insights"]);
  });

  it("Given the month menu was closed with Escape, when it is opened again and a month is picked, then the URL changes as before", async () => {
    await open();
    const [month] = menuButtons();
    await press(month);
    await key("Escape");

    await press(month);
    await press(menuItem("October 2026"));

    expect(url()).toBe("/insights?month=2026-10");
    expect(shownMonth()).toBe("October 2026");
  });
});

describe("technician payroll in v4", () => {
  it("Given tech pay, then the table has a row per tech in the API's order, and the strip shows the API's total for Jobs, Charged, Parts paid back and Tech share; nothing is added up in the app", async () => {
    await open();

    expect(tableRows(payroll()).map(cells)).toEqual([
      ["Bea", "1", "$40.00", "$50.00", "−$3.50"],
      ["Dani", "58", "$36,240.00", "$120.00", "$3,344.00"],
    ]);
    // Not the sum of the two rows.
    const total = ["Jobs", "Charged", "Parts paid back", "Tech share"].map((label) =>
      stat(label, payroll()),
    );
    expect(total).toEqual([["1,300"], ["$79,280.00"], ["$200.00"], ["$13,549.00"]]);
  });

  it('Given a share of -350, then the row reads "−$3.50"', async () => {
    await open();

    expect(tableRows(payroll())).toHaveLength(2);
    expect(cells(tableRow("Bea", payroll())).at(-1)).toBe("−$3.50");
  });

  it("Given Export payroll is pressed, then `exportTechPay` gets the same month and business as before; given an export running, then the button is off", async () => {
    await open("/insights?month=2026-10");
    const looks = isSecondary(payrollButton());
    await press(payrollButton());
    const asked = sentTo("exportTechPay");
    api.answers.exportTechPay = never;

    await press(payrollButton());

    expect(looks).toBe(true);
    expect(asked).toEqual([{ businessId: A, month: "2026-10" }]);
    expect(downloads).toEqual([`${PRODUCT_NAME} · Tech pay · Oct 2026.xlsx`]);
    expect([words(payrollButton() as Element), isOff(payrollButton())]).toEqual([
      "Exporting…",
      true,
    ]);
  });

  it("Given no connection, then Export payroll is off", async () => {
    await open();

    await goOffline();
    const offline = isOff(payrollButton());
    await goOnline();

    expect(offline).toBe(true);
  });

  it("Given no tech line, then Export payroll is off", async () => {
    api.answers.getTechPay = () => ok({ ...payValue("2026-11"), techs: [] });

    await open();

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
    expect(table(payroll())).toBeUndefined();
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
    'Given Export to Excel on each page, then what is asked, the file, "Exporting…" and each banner are as before: %s',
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
    },
  );

  // Compare has no queue.
  it.each([
    ["This month", "/insights", NOVEMBER],
    ["History", HISTORY, YEAR],
  ])(
    'Given Export to Excel above 2,000 jobs, then the file is queued, with "Building file…" and its banner as before: %s',
    async (_page, at, asked) => {
      api.answers.searchJobs = () =>
        ok({
          items: [],
          nextCursor: "next",
          totals: [{ businessId: A, jobs: 2480, amountCents: 1 }],
        });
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
    compare: () => compared("Difference")[0]?.[1],
  };

  it.each([
    ["This month", "/insights", "getOwnerInsights", HELD.month],
    ["History", HISTORY, "listHistoryMonths", HELD.history],
    ["Compare", COMPARE, "getMonthInsights", HELD.compare],
  ])(
    "Given loading, error, empty, offline, a failed reload or no access on each page, then it shows what it showed before, in the same words: %s",
    async (page, at, route, held) => {
      api.answers[route] = never;
      await open(at);
      expect(shown(), "loading").toContain("Adding up your numbers…");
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
      const empty: Record<string, () => unknown> = {
        "This month": () => finishedValue("2026-11", numbersOf(0, 0, 0, 0, 0)),
        History: emptyHistory,
        Compare: () => monthValue("2026-11", none),
      };
      api.answers[route] = () => ok(empty[page]?.());
      freshPage();
      await open(at);
      if (page === "Compare") {
        // No empty state: a month with no jobs shows its zeros.
        expect(compared("November 2026")[0]?.[1].textContent, "empty").toBe("$0");
      } else {
        expect(shown(), "empty").toContain("Nothing collected in this period");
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
    const monthTable = table(payroll());
    const dani = cardOf("Dani", payroll());
    const total = read(payroll());
    freshPage();

    await open(HISTORY);

    expect([monthTable, table()]).toEqual([undefined, undefined]);
    const pay = { Jobs: "58", Charged: "$36,240.00", "Parts paid back": "$120.00" };
    for (const [label, value] of Object.entries({ ...pay, "Tech share": "$3,344.00" })) {
      expect(names(dani, label, value), `${label} in "${dani}"`).toBe(true);
    }
    expect(total).toContain("$13,549.00");
    const november = cardOf("November 2026");
    const month = { "You kept": "$9,870", "Average job": "$130" };
    for (const [label, value] of Object.entries(month)) {
      expect(names(november, label, value), `${label} in "${november}"`).toBe(true);
    }
    expect(november).toContain("$18,420 charged");
    expect(november).toContain("142 jobs");
    expect(november).toContain("↑ 12% vs month before");
  });
});

describe("insights permissions in v4", () => {
  it.each([
    ["This month", "/insights", () => number("Charged")?.[0]],
    ["History", HISTORY, () => picked()[0]],
    ["Compare", COMPARE, () => compared("Difference").length > 0 && "Difference"],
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
        tableRow("Dani", payroll()) !== undefined,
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
      number("Charged")?.[0],
      topicRow("Your techs", "Dani") !== undefined,
      tableRow("Dani", payroll()) !== undefined,
      banner("Downloaded 142 jobs") !== undefined,
      banner("Downloaded tech pay") !== undefined,
    ];
    for (const route of ["getOwnerInsights", "getTechPay"]) {
      api.answers[route] = never;
    }

    await changeBusinesses({ [B]: ["analytics.view_all", "job.view_all", "export.run"] });

    expect(before).toEqual(["$18,420", true, true, true, true]);
    expect(sentTo("getOwnerInsights").at(-1)).toEqual({ businessId: B });
    for (const old of ["$18,420", "$3,344.00", "Dani", "Bea", "Rekey", "Downloaded"]) {
      expect(shown()).not.toContain(old);
    }
    expect(shown()).toContain("Adding up your numbers…");
  });
});
