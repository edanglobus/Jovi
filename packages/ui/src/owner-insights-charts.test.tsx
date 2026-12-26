// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461), "Files" of shape.md: what the phone's chart parts can do for
// the owner's Insights. My month's use of them: insights-charts.test.tsx. New props:
// - BarList rows: `count?` { text, words } beside the name, `lineEnd?` { text, isBest? }, `mark?` 0 to 1
// - ColumnChart `isStacked?` and the tone "striped"; ProgressBar `steps?`, as the web
// - ColumnChart bars: `number?`, drawn inside a stacked part with room (B465, 2026-12-26-1610-phone-customers-back)
// - HeatGrid `columns` (the days), `rows` (two hours each) { label, cells { size, title }[] }[]; HeatLegend `from`, `to`
// - OutlineChart `look` "bars" | "line"
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepPhoneProps, mount, readAloud, textElement } from "../testing/phone";
import * as door from "./index";

/** The person's screen and text size; react-native-web always says 1. */
const screen = vi.hoisted(() => ({ width: 393, fontScale: 1 }));
vi.mock("react-native", async (original) => ({
  ...keepPhoneProps(await original<object>()),
  useWindowDimensions: () => ({ height: 852, scale: 3, ...screen }),
}));
vi.mock("./haptic", () => ({ haptic: vi.fn() }));
afterEach(() => {
  Object.assign(screen, { width: 393, fontScale: 1 });
});

/** Not on the door yet, or not with these props: both are checked when it renders. */
const part = (name: string) => {
  const found = (door as Record<string, unknown>)[name];
  expect(found, `${name} on the door`).toBeDefined();
  return found as ComponentType<Record<string, unknown>>;
};
const broken = /NaN|Infinity|undefined|(width|height): ?-/;
/** What it draws and what it says. */
function draw(name: string, props: Record<string, unknown>) {
  const Part = part(name);
  const view = mount(<Part {...props} />);
  const drawn = {
    html: view.host.innerHTML,
    shown: view.host.textContent ?? "",
    said: readAloud(view.host),
  };
  view.done();
  return drawn;
}

const row = { id: "lockout", label: "Lockout", value: "$1,131", size: 0.8 };
const bars = [
  { id: "kept", tone: "solid", size: 0.5 },
  { id: "pay", tone: "striped", size: 0.3 },
  { id: "parts", tone: "gray", size: 0.1 },
];
const column = { id: "12", label: "Dec", title: "December: $19,065 charged", top: true, bars };

describe("phone chart parts for the owner", () => {
  it("Given `BarList` with a count, a line's end and a mark, then each is drawn and said in words", () => {
    const full = draw("BarList", {
      rows: [
        {
          ...row,
          line: "Team average 29",
          count: { text: "12", words: "12 jobs" },
          lineEnd: { text: "$94 per job, best", isBest: true },
          mark: 0.7,
        },
      ],
    });
    const ofAll = { rows: [{ ...row, lineEnd: { text: "$94 per job" } }] };
    const best = { rows: [{ ...row, lineEnd: { text: "$94 per job", isBest: true } }] };

    expect(full.shown).toMatch(/Lockout\s*12/);
    expect(full.said).toMatch(/Lockout.*12 jobs/);
    expect(full.said).toContain("$1,131");
    expect(full.said).toContain("$94 per job, best");
    expect(full.said).toContain("Team average 29");
    expect(full.html).toMatch(/(left|inset-inline-start|start): ?70%/);
    expect(draw("BarList", ofAll).html).not.toBe(draw("BarList", best).html);
  });

  it("Given `ColumnChart` stacked, then one column holds all its parts, and pay is striped, not only another color", () => {
    const stacked = draw("ColumnChart", { columns: [column], isStacked: true });
    const beside = draw("ColumnChart", { columns: [column] });
    const plain = bars.map((bar) => ({ ...bar, tone: bar.tone === "striped" ? "gray" : bar.tone }));
    const noStripes = draw("ColumnChart", {
      columns: [{ ...column, bars: plain }],
      isStacked: true,
    });

    expect(stacked.html).not.toBe(beside.html);
    expect(stacked.html).toMatch(/<svg\b/);
    expect(noStripes.html).not.toMatch(/<svg\b/);
    expect(stacked.said).toContain("December: $19,065 charged");
    expect(stacked.html).not.toMatch(broken);
  });

  it("Given `ColumnChart` stacked with large text, then it is a list and each column's words show", () => {
    Object.assign(screen, { width: 320, fontScale: 2 });

    const list = draw("ColumnChart", { columns: [column], isStacked: true });

    expect(list.shown).toContain("December: $19,065 charged");
    expect(list.html).toMatch(/<svg\b/);
  });

  it("Given `ColumnChart` stacked with a number in each part, then it is drawn inside in dark, and the column's words are still what is read aloud", () => {
    const title = "December: Came back 20, New 67";
    const Columns = part("ColumnChart");
    const parts = [
      { id: "back", tone: "solid", size: 0.2, number: "20" },
      { id: "new", tone: "gray", size: 0.66, number: "67" },
    ];

    const view = mount(<Columns columns={[{ ...column, title, bars: parts }]} isStacked />);
    const numbers = ["20", "67"].map((text) => textElement(view.host, text));
    const looks = numbers.map((one) => [
      one.getAttribute("data-class"),
      one.closest('[style*="height"]')?.getAttribute("style"),
    ]);
    const said = readAloud(view.host);
    view.done();

    for (const [look] of looks) expect(look).toContain("text-text-primary");
    // Inside its own part, which keeps the height of its size.
    expect(looks.map(([, style]) => style)).toEqual([
      expect.stringContaining("height: 32px"),
      expect.stringContaining("height: 105.6px"),
    ]);
    expect(said).toContain(title);
    expect(said).not.toMatch(/\b20\b.*\b20\b/);
  });

  it("Given a part too low for its number, then it has none, and the column's words still say it", () => {
    const title = "December: Came back 3, New 67";
    const low = [
      { id: "back", tone: "solid", size: 0.03, number: "3" },
      { id: "new", tone: "gray", size: 0.66, number: "67" },
    ];

    const { shown, said } = draw("ColumnChart", {
      columns: [{ ...column, title, bars: low }],
      isStacked: true,
    });

    expect(shown).toBe("67Dec");
    expect(said).toContain(title);
  });

  it("Given `ProgressBar` with steps, then it has one piece for each, 3 of 10 full, and still says 3 of 10", () => {
    const Bar = part("ProgressBar");

    const view = mount(<Bar label="7 more jobs" value={3} max={10} steps />);

    const bar = view.one("progressbar");
    const looks = [...bar.children].map((one) => one.getAttribute("data-class"));
    expect(bar.getAttribute("aria-valuenow")).toBe("3");
    expect(bar.getAttribute("aria-valuemax")).toBe("10");
    expect(looks).toHaveLength(10);
    expect(new Set(looks.slice(0, 3)).size).toBe(1);
    expect(new Set(looks.slice(3)).size).toBe(1);
    expect(looks[0]).not.toBe(looks[9]);
    view.done();
  });

  it("Given `BarList`, `ColumnChart` and `ProgressBar` without the new props, then they draw as before", () => {
    const old = [{ id: "a", tone: "solid", size: 0.5 }];

    expect(
      draw("BarList", { rows: [{ ...row, line: "12 jobs" }], top: "lockout" }).html,
    ).toMatchInlineSnapshot(
      `"<div class="css-view-g5y9jx"><div aria-label="Lockout, $1,131, 12 jobs" data-class="gap-1.5 border-t border-border-default py-3" class="css-view-g5y9jx"><div data-class="flex-row flex-wrap justify-between gap-x-4" class="css-view-g5y9jx"><div dir="auto" data-class="shrink font-sans text-body font-[500] text-text-primary" class="css-text-146c3p1">Lockout</div><div dir="auto" data-class="font-sans text-body font-[500] tabular-nums text-text-primary" class="css-text-146c3p1">$1,131</div></div><div data-class="h-1.5 rounded-[2px] bg-chart-kept" class="css-view-g5y9jx" style="width: 80%;"></div><div dir="auto" data-class="font-sans text-body-small text-text-tertiary" class="css-text-146c3p1">12 jobs</div></div></div>"`,
    );
    expect(draw("ColumnChart", { columns: [{ ...column, bars: old }] }).html).toMatchInlineSnapshot(
      `"<div data-class="gap-3" class="css-view-g5y9jx"><div data-class="flex-row" class="css-view-g5y9jx"><div aria-label="December: $19,065 charged" data-class="flex-1 justify-end gap-1" class="css-view-g5y9jx"><div data-class="flex-row items-end justify-center gap-0.5 px-1" class="css-view-g5y9jx"><div data-class="max-w-8 flex-1 rounded-[5px] bg-chart-kept" class="css-view-g5y9jx" style="height: 52px;"></div></div><div dir="auto" data-class="mt-1 text-center font-sans text-caption font-[600] text-text-primary" class="css-text-146c3p1">Dec</div></div></div></div>"`,
    );
    expect(
      draw("ProgressBar", { label: "Get started", value: 2, max: 5 }).html,
    ).toMatchInlineSnapshot(
      `"<div aria-label="Get started" role="progressbar" aria-valuemax="5" aria-valuemin="0" aria-valuenow="2" data-class="h-1.5 overflow-hidden rounded-full bg-bg-selected" class="css-view-g5y9jx"><div data-class="h-full rounded-full bg-text-primary" class="css-view-g5y9jx" style="width: 40%;"></div></div>"`,
    );
  });
});

describe("phone HeatGrid and OutlineChart", () => {
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const HOURS = ["6 AM", "8 AM", "10 AM", "12 PM", "2 PM", "4 PM", "6 PM", "8 PM", "10 PM"];
  const grid = (size: number) => ({
    columns: DAYS.map((day) => day.slice(0, 1)),
    rows: HOURS.map((label) => ({
      label,
      cells: DAYS.map((day) => ({ size, title: `${day}, ${label}: ${size * 10} jobs` })),
    })),
  });

  it("Given `HeatGrid`, then each block is read aloud, in one stop per two hours", () => {
    const Grid = part("HeatGrid");

    const view = mount(<Grid {...grid(0.5)} />);

    const said = readAloud(view.host);
    for (const day of DAYS) expect(said).toContain(`${day}, 6 AM: 5 jobs`);
    const stops = [...view.host.querySelectorAll("[aria-label]")].filter((one) =>
      one.getAttribute("aria-label")?.includes("Monday"),
    );
    expect(stops).toHaveLength(HOURS.length);
    view.done();
  });

  it("Given a grid of zeros, then `HeatGrid` draws nothing broken, and a full one looks different", () => {
    const [none, full] = [0, 1].map((size) => draw("HeatGrid", grid(size)));

    expect(none?.html).not.toMatch(broken);
    expect(full?.html).not.toMatch(broken);
    expect(none?.html.replace(/\d+ jobs/g, "")).not.toBe(full?.html.replace(/\d+ jobs/g, ""));
  });

  it("Given `HeatLegend`, then the shades go from Quiet to Busy in words", () => {
    expect(draw("HeatLegend", { from: "Quiet", to: "Busy" }).said).toMatch(/Quiet.*Busy/s);
  });

  it("Given no job yet, then `OutlineChart` draws bars or a line, which a screen reader skips", () => {
    const [barsLook, lineLook] = ["bars", "line"].map((look) => draw("OutlineChart", { look }));

    expect(barsLook?.html).not.toBe(lineLook?.html);
    for (const one of [barsLook, lineLook]) {
      expect(one?.html).not.toBe("");
      expect(one?.said).toBe("");
      expect(one?.html).not.toMatch(broken);
    }
  });

  it("Given `HeatGrid` and `OutlineChart`, then `@jovi/ui` exports each, with a story", () => {
    for (const name of ["HeatGrid", "OutlineChart"]) {
      expect(part(name)).toBeDefined();
      // The page's own URL here is happy-dom's, which `fs` doesn't take.
      const story = fileURLToPath(import.meta.resolve(`./components/${name}.stories.tsx`));
      expect(existsSync(story), name).toBe(true);
    }
  });
});
