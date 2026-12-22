// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2, Shared parts): rows with a
// bar each. Assumed: a row is an <li>; the bar's length is `width` or `inline-size` in percent.
import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BarList } from "./index";

const rowsOf = (out: string) => out.match(/<li\b.*?<\/li>/gs) ?? [];
const shownText = (out: string) => out.split(/<[^>]+>/).filter((part) => part !== "");
const barOf = (row: string | undefined) =>
  /(?:inline-size|width):\s*([\d.]+)%/.exec(row ?? "")?.[1];

/** A stand-in for the app's router link: marks itself so the test can see it was used. */
function FakeRouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-router-link="" {...props} />;
}

const rows = [
  {
    id: "cash",
    label: "Cash · 75%",
    value: "$7,500",
    size: 1,
    href: "/jobs?payment=cash",
    name: "Open Cash jobs, November 2026",
  },
  { id: "dani", label: "Dani", line: "58 jobs", avatar: "Dani", value: "$3,750", size: 0.5 },
  { id: "none", label: "Not set", value: "$0", size: 0 },
];

describe("@jovi/ui/web BarList", () => {
  it("Given `BarList`, then a row with `href` is a link with its `name`, one without is plain, and `size` 0 to 1 sets the bar", () => {
    const [cash, dani, none] = rowsOf(renderToStaticMarkup(<BarList rows={rows} />));

    expect(cash).toMatch(/<a\b[^>]*href="\/jobs\?payment=cash"/);
    expect(cash).toMatch(/<a\b[^>]*aria-label="Open Cash jobs, November 2026"/);
    expect(shownText(cash ?? "")).toEqual(["Cash · 75%", "$7,500"]);
    // The avatar's initials, then the words.
    expect(shownText(dani ?? "")).toEqual(["D", "Dani", "58 jobs", "$3,750"]);
    expect(shownText(none ?? "")).toEqual(["Not set", "$0"]);
    expect(`${dani}${none}`).not.toContain("<a");
    expect([cash, dani, none].map(barOf)).toEqual(["100", "50", "0"]);
  });

  it("Given `render` (a router link element), then each linked row renders through it with its own `href` and `name`", () => {
    const [cash, dani] = rowsOf(
      renderToStaticMarkup(<BarList rows={rows} render={<FakeRouterLink />} />),
    );

    expect(cash).toContain("data-router-link");
    expect(cash).toContain('href="/jobs?payment=cash"');
    expect(cash).toContain('aria-label="Open Cash jobs, November 2026"');
    expect(shownText(cash ?? "")).toEqual(["Cash · 75%", "$7,500"]);
    expect(dani).not.toContain("data-router-link");
  });
});
