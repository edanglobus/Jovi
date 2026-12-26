// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2: History and Compare). The
// pages with their hooks in happy-dom, on a small test router. No network: the API and the signed
// in person are fakes. The fake file says which markup is assumed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  card,
  cardRows,
  cells,
  endPage,
  holding,
  isSecondary,
  linkNamed,
  menuButtons,
  menuItem,
  menuItems,
  news,
  openButton,
  openPage,
  picked,
  press,
  radio,
  radios,
  startPage,
  tableRow,
  tableRows,
  texts,
  title,
  url,
  words,
} from "../../../test/insights-page.fake";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const PAGES = { month: InsightsPage, history: ArchivePage, compare: ComparePage, LinkProvider };
const HISTORY = "/insights/history";
const open = (at: string) => openPage(PAGES, at);

beforeEach(startPage);
afterEach(endPage);

describe("history in v4", () => {
  it("Given the years, then `Segmented` offers them newest first, then All time, with the URL's year picked; a pick changes the URL as before", async () => {
    await open(`${HISTORY}?year=2025`);
    const group = document.querySelector('[role="radiogroup"]');
    const offered = radios().map(words);
    const first = [picked(), tableRows().map((row) => cells(row)[0])];

    await press(radio("2026"));
    const second = [picked(), url(), tableRow("November 2026") !== undefined];
    await press(radio("All time"));

    expect(group?.getAttribute("aria-label")).toBeTruthy();
    expect(offered).toEqual(["2026", "2025", "All time"]);
    expect(first).toEqual([["2025"], ["December 2025"]]);
    expect(second).toEqual([["2026"], `${HISTORY}?year=2026`, true]);
    expect([picked(), url()]).toEqual([["All time"], `${HISTORY}?year=all`]);
    expect(tableRows()).toHaveLength(4);
  });

  it("Given a month's row, then it shows the same seven values, and a click opens `/insights?month=2026-11`", async () => {
    await open(HISTORY);
    const labels = [...document.querySelectorAll('th[scope="col"]')].map(words);
    const values = cells(tableRow("November 2026"));

    await press(tableRow("November 2026")?.querySelectorAll("td")[1]);

    expect(labels).toEqual([
      "Month",
      "Revenue",
      "Profit",
      "Jobs",
      "Settlement",
      "Avg. ticket",
      "vs prev.",
    ]);
    expect(values).toEqual([
      "November 2026",
      "$18,420",
      "$9,870",
      "142",
      "Closed",
      "$130",
      "↑ 12%",
    ]);
    expect([url(), title()]).toEqual(["/insights?month=2026-11", "Insights"]);
  });

  it("Given a month's row, when Enter is pressed on its open button, then `/insights?month=2026-11` opens", async () => {
    await open(HISTORY);
    // Enter on a real <button> is a click; happy-dom does not turn the key into one.
    const byKey = openButton(tableRow("November 2026"));
    byKey?.focus();
    const focused = document.activeElement === byKey;

    await press(byKey);

    expect([byKey?.type, focused]).toEqual(["button", true]);
    expect(byKey?.getAttribute("aria-label")).toContain("November 2026");
    expect([url(), title()]).toEqual(["/insights?month=2026-11", "Insights"]);
  });
});

describe("compare in v4", () => {
  it("Given two months, then Compare shows the same three cards and five numbers, with the Difference green for good news and red for bad", async () => {
    await open("/insights/compare?month=2026-11&with=2025-11");

    const rows = (name: string) => cardRows(name).map(texts);
    expect(rows("November 2026")).toEqual([
      ["Revenue", "$18,420"],
      ["Business profit", "$9,870"],
      ["Jobs", "142"],
      ["Avg. ticket", "$130"],
      ["Cancel rate", "4.2%"],
    ]);
    expect(rows("November 2025")).toEqual([
      ["Revenue", "$16,446"],
      ["Business profit", "$9,870"],
      ["Jobs", "150"],
      ["Avg. ticket", "—"],
      ["Cancel rate", "5.9%"],
    ]);
    expect(rows("Difference")).toEqual([
      ["Revenue", "+12%"],
      ["Business profit", "Same"],
      ["Jobs", "−8"],
      ["Avg. ticket", "—"],
      ["Cancel rate", "−1.7 pt"],
    ]);
    const lines = { "November 2026": "This year", "November 2025": "Last year" };
    for (const [name, line] of Object.entries({
      ...lines,
      Difference: "November 2026 vs 2025",
    })) {
      expect(texts(card(name)), name).toContain(line);
    }
    const color = (name: string, text: string) => news(holding(text, card(name)));
    expect(["+12%", "Same", "−8", "—", "−1.7 pt"].map((text) => color("Difference", text))).toEqual(
      ["good", "none", "bad", "none", "good"],
    );
    expect(color("November 2026", "$18,420")).toBe("none");
  });

  it("Given Same month last year, Full year and both month menus, then each goes where it went before", async () => {
    await open("/insights/compare?month=2026-11&with=2026-10");
    const lastYear = () => button("Same month last year");
    const looks = [
      ...menuButtons().map(isSecondary),
      isSecondary(lastYear()),
      isSecondary(linkNamed("Full year")),
    ];
    const unpressed = lastYear()?.getAttribute("aria-pressed");
    await press(lastYear());
    const pressed = [lastYear()?.getAttribute("aria-pressed"), url()];
    await press(menuButtons()[1]);
    const offered = menuItems().map(words);
    await press(menuItem("September 2026"));
    const pickedB = url();
    await press(menuButtons()[0]);
    await press(menuItem("October 2026"));
    const pickedA = url();

    await press(linkNamed("Full year"));

    expect(looks).toEqual([true, true, true, true]);
    expect(unpressed).toBe("false");
    expect(pressed).toEqual(["true", "/insights/compare?month=2026-11&with=2025-11"]);
    expect(offered).toHaveLength(24);
    expect(pickedB).toBe("/insights/compare?month=2026-11&with=2026-09");
    expect(pickedA).toBe("/insights/compare?month=2026-10&with=2026-09");
    expect(url()).toBe(`${HISTORY}?year=2026`);
  });
});
