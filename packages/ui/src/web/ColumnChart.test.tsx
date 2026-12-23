// Spec: agent-os/specs/2026-12-23-0012-web-insights (Shared parts): stacked columns over a scale.
import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ColumnChart } from "./index";

const columnsOf = (out: string) => out.match(/<li\b.*?<\/li>/gs) ?? [];

/** A stand-in for the app's router link: marks itself so the test can see it was used. */
function FakeRouterLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a data-router-link="" {...props} />;
}

const scale = [
  { label: "$0", size: 0 },
  { label: "$24K", size: 1 },
];
const november = {
  id: "11",
  label: "Nov",
  title: "November · Charged $24,000",
  top: true,
  parts: [{ tone: "solid" as const, size: 1 }],
  tip: { title: "November", rows: [{ label: "Charged", value: "$24,000" }] },
};
const linked = { ...november, href: "/jobs?month=2026-11", name: "Open November jobs" };
const draw = (column: typeof november & { href?: string; name?: string }) =>
  columnsOf(
    renderToStaticMarkup(
      <ColumnChart columns={[column]} scale={scale} render={<FakeRouterLink />} />,
    ),
  )[0] ?? "";

describe("@jovi/ui/web ColumnChart", () => {
  it("Given a column with `href`, then it is a link through `render` with its `name`, and its words are read", () => {
    const out = draw(linked);

    expect(out).toContain("data-router-link");
    expect(out).toContain('href="/jobs?month=2026-11"');
    expect(out).toContain('aria-label="Open November jobs"');
    expect(out).toContain(november.title);
    expect(out).not.toContain("tabindex");
  });

  it("Given a plain column with a `tip`, then the keyboard reaches it and its words name it", () => {
    const out = draw(november);

    expect(out).not.toContain("<a");
    expect(out.match(/tabindex="0"/g)).toHaveLength(1);
    const named = /role="group"[^>]*aria-labelledby="([^"]+)"/.exec(out)?.[1];
    expect(out).toContain(`id="${named}" class="sr-only">${november.title}<`);
  });

  it("Given a plain column with no `tip`, then there is nothing to reach", () => {
    const { tip, ...plain } = november;

    const out = columnsOf(renderToStaticMarkup(<ColumnChart columns={[plain]} scale={scale} />))[0];

    expect(tip).toBeDefined();
    expect(out).toContain(november.title);
    expect(out).not.toContain("tabindex");
  });
});
