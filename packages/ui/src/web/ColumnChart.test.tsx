// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2, Shared parts): upright bars.
// Assumed: a column is an <li>; the bar's height is `height` or `block-size` in percent. No ink bar
// since agent-os/specs/2026-12-23-0012-web-insights: the top bar has a chart color.
import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ColumnChart } from "./index";

const columnsOf = (out: string) => out.match(/<li\b.*?<\/li>/gs) ?? [];
const heightOf = (column: string | undefined) =>
  /(?:block-size|height):\s*([\d.]+)%/.exec(column ?? "")?.[1];

/** A stand-in for the app's router link: marks itself so the test can see it was used. */
function FakeRouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-router-link="" {...props} />;
}

const columns = [
  {
    id: "6",
    label: "Sat",
    title: "Sat · $4,210 · 9 jobs",
    size: 1,
    top: true,
    href: "/jobs?weekday=6",
    name: "Open Saturday jobs, November 2026",
  },
  { id: "0", label: "Sun", title: "Sun · $2,105 · 4 jobs", size: 0.5, top: false },
  { id: "1", label: "Mon", title: "Mon · $0 · 0 jobs", size: 0, top: false },
];

describe("@jovi/ui/web ColumnChart", () => {
  it("Given `ColumnChart`, then a column with `href` is a link with its `name`, one without is plain, and `size` 0 to 1 sets the bar", () => {
    const [sat, sun, mon] = columnsOf(renderToStaticMarkup(<ColumnChart columns={columns} />));

    expect(sat).toMatch(/<a\b[^>]*href="\/jobs\?weekday=6"/);
    expect(sat).toMatch(/<a\b[^>]*aria-label="Open Saturday jobs, November 2026"/);
    expect(sat).toContain(">Sat<");
    expect(sun).toContain(">Sun<");
    expect(`${sun}${mon}`).not.toContain("<a");
    expect([sat, sun, mon].map(heightOf)).toEqual(["100", "50", "0"]);
  });

  it("Given a column chart, then only the top bar stands out, none is ink, and every column holds its words", () => {
    const out = columnsOf(renderToStaticMarkup(<ColumnChart columns={columns} />));

    const [sat, sun, mon] = out.map(
      (column) => /<div title="[^"]*" class="([^"]*)"/.exec(column)?.[1],
    );
    expect(sat).toBeDefined();
    expect(sat).not.toBe(sun);
    expect(sun).toBe(mon);
    expect(out.join("")).not.toMatch(/[" ]bg-text-primary[" ]/);
    columns.forEach(({ title }, index) => {
      expect(out[index]).toContain(title);
    });
  });

  it("Given `render` (a router link element), then each linked column renders through it with its own `href` and `name`", () => {
    const [sat, sun] = columnsOf(
      renderToStaticMarkup(<ColumnChart columns={columns} render={<FakeRouterLink />} />),
    );

    expect(sat).toContain("data-router-link");
    expect(sat).toContain('href="/jobs?weekday=6"');
    expect(sat).toContain('aria-label="Open Saturday jobs, November 2026"');
    expect(sun).not.toContain("data-router-link");
  });
});
