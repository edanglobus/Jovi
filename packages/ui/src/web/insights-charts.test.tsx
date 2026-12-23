// Spec: agent-os/specs/2026-12-23-0012-web-insights (Shared parts): what the Insights cards add to
// the chart parts. Text props only. Assumed props, a `size` always 0 to 1:
// - ChartCard `topic?`, `tint?`, `note?`; StatStrip item `bars?: { size, top? }[]` (silent)
// - BarList `top?`: the id of the solid row, null for none
// - ColumnChart column `parts?: { tone: "solid" | "striped" | "gray", size }[]`, first at the
//   bottom; `scale?: { label, size }[]`
// - RunningChart `days` (in the month), `lines: { id, label, look: "solid" | "dotted" | "thin",
//   points: { day, size, title }[] }[]`, `marks?: { day, label }[]`
// - HeatGrid `columns: string[]`, `rows: { label, cells: { size, title }[] }[]`
// - SplitBar `parts: { id, label, value, size, tone }[]`, tones as ColumnChart's
import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import * as door from "./index";

const { BarList, ChartCard, ColumnChart, StatStrip } = door;

/** Not on the door yet, or their new props are not: their names are checked when they render. */
type Loose = ComponentType<Record<string, unknown>>;
const part = (name: string) => {
  const found = (door as Record<string, unknown>)[name];
  expect(found, `${name} on the door`).toBeDefined();
  return found as Loose;
};
const loose = (component: unknown) => component as Loose;

/** Markup without the classes that only color it. */
const isColor = (name: string) =>
  /(^|:)(bg-|border-border|text-(text|money|status|chart|fg|brand)-)/.test(name);
const withoutColors = (out: string) =>
  out.replace(
    /class="([^"]*)"/g,
    (_, names: string) =>
      `class="${names
        .split(" ")
        .filter((name) => !isColor(name))
        .join(" ")}"`,
  );
const shownText = (out: string) => out.split(/<[^>]+>/).filter((text) => text !== "");
const broken = /NaN|Infinity|undefined|null|(width|height|size): ?-/;

describe("chart parts without the new props", () => {
  it("Given `ChartCard`, `StatStrip` and `ColumnChart` without the new props, then their markup is as before, but for colors", () => {
    const card = renderToStaticMarkup(
      <ChartCard title="By weekday" line="Saturday paid the most">
        <p>Chart</p>
      </ChartCard>,
    );
    const strip = renderToStaticMarkup(
      <StatStrip items={[{ label: "Jobs today", value: "4", line: "1 done" }]} />,
    );
    const chart = renderToStaticMarkup(
      <ColumnChart
        columns={[
          { id: "6", label: "Sat", title: "Sat · 9 jobs", size: 1, top: true },
          { id: "0", label: "Sun", title: "Sun · 4 jobs", size: 0.5, top: false },
        ]}
      />,
    );

    expect(withoutColors(card)).toMatchInlineSnapshot(
      `"<section aria-labelledby="_R_0_" class="@container m-0 box-border min-w-0 rounded-sheet border font-sans shadow-[0_1px_2px_color-mix(in_oklab,var(--color-text-primary)_5%,transparent)]"><div class="flex flex-col gap-5 p-4 @min-[400px]:p-6"><div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 font-sans"><div class="min-w-0 flex-1 basis-60 wrap-anywhere"><h2 id="_R_0_" class="m-0 text-body font-[600]">By weekday</h2><p class="m-0 text-body-small">Saturday paid the most</p></div></div><p>Chart</p></div></section>"`,
    );
    expect(withoutColors(strip)).toMatchInlineSnapshot(
      `"<div class="@container m-0 box-border rounded-sheet border font-sans shadow-[0_1px_2px_color-mix(in_oklab,var(--color-text-primary)_5%,transparent)]"><dl class="m-0 grid gap-x-6 gap-y-4 px-4 py-4 @min-[280px]:grid-cols-2 @min-[400px]:px-6 @min-[640px]:auto-cols-fr @min-[640px]:grid-flow-col @min-[640px]:grid-cols-none"><div class="min-w-0"><dt class="m-0 text-body-small">Jobs today</dt><dd title="4" class="m-0 mt-0.5 truncate text-heading-2 tabular-nums">4</dd><dd class="m-0 text-body-small">1 done</dd></div></dl></div>"`,
    );
    expect(withoutColors(chart)).toMatchInlineSnapshot(
      `"<ul class="@container m-0 flex list-none p-0 font-sans"><li class="relative m-0 min-w-0 flex-1"><div class="flex flex-col gap-2 pt-1"><div class="flex h-[120px] items-end px-0.5 border-0 border-b border-solid"><div title="Sat · 9 jobs" class="mx-auto w-full max-w-12 rounded-t-[4px]" style="height:100%"></div></div><span aria-hidden="true" class="flex justify-center whitespace-nowrap text-caption">Sat</span><span id="_R_0_-0" class="sr-only">Sat · 9 jobs</span></div></li><li class="relative m-0 min-w-0 flex-1"><div class="flex flex-col gap-2 pt-1"><div class="flex h-[120px] items-end px-0.5 border-0 border-b border-solid"><div title="Sun · 4 jobs" class="mx-auto w-full max-w-12 rounded-t-[4px]" style="height:50%"></div></div><span aria-hidden="true" class="flex justify-center whitespace-nowrap text-caption font-[400]">Sun</span><span id="_R_0_-1" class="sr-only">Sun · 4 jobs</span></div></li></ul>"`,
    );
  });
});

describe("chart parts with the new props", () => {
  it("Given `ChartCard` `topic`, `note` and `tint`, then the topic is above the title, the note is last, and only a tinted card has the tint", () => {
    const Card = loose(ChartCard);
    const props = { topic: "Job types", title: "Lockout brings the most", note: "In December" };

    const plain = renderToStaticMarkup(
      <Card {...props}>
        <p>Chart</p>
      </Card>,
    );
    const tinted = renderToStaticMarkup(
      <Card {...props} tint>
        <p>Chart</p>
      </Card>,
    );

    const texts = ["Job types", "Lockout brings the most", "Chart", "In December"];
    expect(shownText(plain)).toEqual(texts);
    expect(shownText(tinted)).toEqual(texts);
    expect(/<h2\b[^>]*>([^<]*)</.exec(plain)?.[1]).toBe("Lockout brings the most");
    const surface = (out: string) => /^<section\b[^>]*\bbg-bg-surface\b/.test(out);
    expect([surface(plain), surface(tinted)]).toEqual([true, false]);
  });

  it("Given `BarList` `top`, then that row's bar is the solid one, and with null every bar is light", () => {
    const List = loose(BarList);
    const rows = [
      { id: "a", label: "No area", value: "$90", size: 1 },
      { id: "b", label: "Austin", value: "$50", size: 0.5 },
    ];
    const bars = (top: string | null) =>
      [
        ...renderToStaticMarkup(<List rows={rows} top={top} />).matchAll(
          /class="([^"]*)" style="[^"]*(?:width|inline-size)/g,
        ),
      ].map(([, look]) => look);

    const named = bars("b");
    const none = bars(null);

    expect(named).toHaveLength(2);
    expect(named[0]).not.toBe(named[1]);
    expect(none).toEqual([named[0], named[0]]);
  });

  it("Given `ColumnChart` `parts` and `scale`, then a column draws each part in its own look, a part of 0 breaks nothing, and the scale's words show", () => {
    const Chart = loose(ColumnChart);
    const column = (id: string, sizes: number[]) => ({
      id,
      label: id,
      title: `${id} words`,
      size: 1,
      top: false,
      parts: sizes.map((size, index) => ({ tone: ["solid", "striped", "gray"][index], size })),
    });

    const out = renderToStaticMarkup(
      <Chart
        columns={[column("Nov", [0.5, 0.3, 0.2]), column("Dec", [0, 0, 0])]}
        scale={[
          { label: "$24K", size: 1 },
          { label: "$0", size: 0 },
        ]}
      />,
    );

    const [november = ""] = out.match(/<li\b.*?<\/li>/gs) ?? [];
    const looks = [
      ...november.matchAll(/class="([^"]*)"[^>]*style="[^"]*(?:height|block-size)/g),
    ].map(([, look]) => look);
    expect(new Set(looks).size).toBeGreaterThanOrEqual(3);
    for (const text of ["$24K", "$0", "Nov words", "Dec words"]) {
      expect(shownText(out)).toContain(text);
    }
    expect(out).not.toMatch(broken);
  });

  it("Given a `StatStrip` item with `bars`, then they are drawn and never read out", () => {
    const Strip = loose(StatStrip);
    const item = { label: "Charged", value: "$19,065", line: "$16,260 by Nov 22" };
    const bars = [{ size: 0.5 }, { size: 0 }, { size: 1, top: true }];

    const out = renderToStaticMarkup(<Strip items={[{ ...item, bars }]} />);

    expect(out.match(/(?:height|block-size): ?\d+%/g)).toHaveLength(3);
    expect(out).toContain('aria-hidden="true"');
    expect(shownText(out)).toEqual(["Charged", "$19,065", "$16,260 by Nov 22"]);
    expect(out).not.toMatch(broken);
  });
});

describe("the new chart parts", () => {
  it("Given `RunningChart`, then its lines and each point's words show, and a value of 0 or none draws nothing broken", () => {
    const Running = part("RunningChart");
    const line = (id: string, look: string, sizes: number[]) => ({
      id,
      label: id,
      look,
      points: sizes.map((size, index) => ({ day: index + 1, size, title: `${id} ${index + 1}` })),
    });
    const draw = (lines: unknown[]) =>
      renderToStaticMarkup(
        <Running days={31} lines={lines} marks={[{ day: 2, label: "Today" }]} />,
      );

    const full = draw([line("December", "solid", [0, 0.6]), line("November", "thin", [0.1, 1])]);
    const zero = draw([line("December", "solid", [0, 0]), line("Booked", "dotted", [0])]);
    const none = draw([]);

    for (const text of ["December", "November", "December 2", "November 1", "Today"]) {
      expect(shownText(full)).toContain(text);
    }
    expect(full).toMatch(/<(path|polyline)\b/);
    for (const out of [full, zero, none]) expect(out).not.toMatch(broken);
  });

  it("Given `HeatGrid`, then its days, hours and each block's words show, and a value of 0 or none draws nothing broken", () => {
    const Grid = part("HeatGrid");
    const cells = (sizes: number[]) =>
      sizes.map((size, index) => ({ size, title: `block ${index}` }));
    const draw = (rows: unknown[]) =>
      renderToStaticMarkup(<Grid columns={["6 AM", "8 AM"]} rows={rows} />);

    const full = draw([{ label: "Mon", cells: cells([0, 1]) }]);
    const zero = draw([{ label: "Mon", cells: cells([0, 0]) }]);
    const none = draw([]);

    for (const text of ["Mon", "6 AM"]) expect(shownText(full)).toContain(text);
    expect(full).toMatch(/block 0.*block 1/s);
    for (const out of [full, zero, none]) expect(out).not.toMatch(broken);
  });

  it("Given `SplitBar`, then each part's name and value show, and a value of 0 or none draws nothing broken", () => {
    const Split = part("SplitBar");
    const parts = (sizes: number[]) =>
      sizes.map((size, index) => ({
        id: String(index),
        label: ["Paid to you", "Paid to your techs"][index],
        value: `$${size * 100}`,
        size,
        tone: ["solid", "striped"][index],
      }));
    const draw = (sizes: number[]) => renderToStaticMarkup(<Split parts={parts(sizes)} />);

    const full = draw([0.75, 0.25]);
    const zero = draw([0, 0]);
    const none = draw([]);

    expect(shownText(full)).toEqual(["Paid to you", "$75", "Paid to your techs", "$25"]);
    expect(shownText(zero)).toContain("$0");
    for (const out of [full, zero, none]) expect(out).not.toMatch(broken);
  });
});
