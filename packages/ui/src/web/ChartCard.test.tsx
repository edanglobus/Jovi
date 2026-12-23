// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (shape.md, Part 2): the card a chart
// sits in.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChartCard } from "./index";

const shownText = (out: string) => out.split(/<[^>]+>/).filter((part) => part !== "");

describe("@jovi/ui/web ChartCard", () => {
  it("Given a title, line, action and children, then a <section> named by its <h2> shows them in that order; left out, no line or action", () => {
    const full = renderToStaticMarkup(
      <ChartCard
        title="By weekday"
        line="Saturday paid the most"
        action={<button type="button">Export</button>}
      >
        <p>Chart</p>
      </ChartCard>,
    );
    const bare = renderToStaticMarkup(
      <ChartCard title="By weekday">
        <p>Chart</p>
      </ChartCard>,
    );

    const id = /<h2\b[^>]*\bid="([^"]+)"/.exec(full)?.[1];
    expect(id).toBeDefined();
    expect(full).toMatch(/^<section\b/);
    expect(full).toContain(`aria-labelledby="${id}"`);
    expect(shownText(full)).toEqual(["By weekday", "Saturday paid the most", "Export", "Chart"]);
    expect(shownText(bare)).toEqual(["By weekday", "Chart"]);
  });
});
