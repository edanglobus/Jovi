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

  it("Given a narrow window, then the numbers wrap into fewer columns", () => {
    const out = renderToStaticMarkup(<StatStrip items={[{ label: "Jobs today", value: "4" }]} />);

    expect(out).toContain("@container");
    expect(out).toContain("@min-[280px]:grid-cols-2");
    expect(out).toContain("@min-[640px]:grid-flow-col");
  });

  // Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (Part 2, Shared parts).
  it("Given `StatStrip` `lineTone`, then the line is green for good and red for bad; left out, it looks as before", () => {
    const lineClass = (lineTone?: "good" | "bad") => {
      const item = { label: "Revenue", value: "$18,420", line: "12%" };
      const items = [lineTone ? { ...item, lineTone } : item];
      const out = renderToStaticMarkup(<StatStrip items={items} />);
      return /<dd class="([^"]*)">12%</.exec(out)?.[1];
    };

    expect(lineClass("good")).toMatch(/text-(money-positive|status-success)/);
    expect(lineClass("good")).not.toContain("text-text-tertiary");
    expect(lineClass("bad")).toMatch(/text-(money-negative|status-danger)/);
    expect(lineClass()).toBe("m-0 text-body-small text-text-tertiary");
  });
});
