// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (shape.md, Look): the day's numbers in one card.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatStrip } from "./index";

/** Text between tags, in order. */
const shownText = (out: string) => out.split(/<[^>]+>/).filter((part) => part !== "");

describe("@jovi/ui/web StatStrip", () => {
  it("Given items, then one <dl> shows each label, value and line in order; no line, then none", () => {
    const out = renderToStaticMarkup(
      <StatStrip
        items={[
          { label: "Jobs today", value: "4", line: "1 done, 1 in progress" },
          { label: "Booked", value: "$895.00" },
        ]}
      />,
    );

    expect(out.match(/<dl\b/g)).toHaveLength(1);
    expect(out.match(/<dt\b/g)).toHaveLength(2);
    expect(shownText(out)).toEqual([
      "Jobs today",
      "4",
      "1 done, 1 in progress",
      "Booked",
      "$895.00",
    ]);
  });

  it("Given a big amount in a narrow window, then it wraps and is never cut short", () => {
    const out = renderToStaticMarkup(
      <StatStrip items={[{ label: "Booked", value: "$100,594.99" }]} />,
    );

    expect(out).not.toContain("truncate");
    expect(out).toContain("[overflow-wrap:anywhere]");
  });

  it("Given `divided`, then the numbers have lines between them, with no bars", () => {
    const items = [{ label: "To call again", value: "6" }];

    const out = renderToStaticMarkup(<StatStrip items={items} divided />);

    expect(out).toContain("gap-px");
    expect(renderToStaticMarkup(<StatStrip items={items} />)).not.toContain("gap-px");
    // The second column is for the bars: without them the value would land in it.
    expect(out).not.toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(shownText(out)).toEqual(["To call again", "6"]);
  });

  it("Given a narrow window, then the numbers wrap into fewer columns", () => {
    const out = renderToStaticMarkup(<StatStrip items={[{ label: "Jobs today", value: "4" }]} />);

    expect(out).toContain("@container");
    expect(out).toContain("@min-[300px]:grid-cols-2");
    expect(out).toContain("@min-[640px]:grid-flow-col");
  });
});
