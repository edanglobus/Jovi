// Spec: agent-os/specs/2026-12-23-2100-empty-states (B560): the charts to come, and ten jobs to go.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OutlineChart, ProgressBar } from "./index";

describe("@jovi/ui/web OutlineChart", () => {
  it.each(["bars", "grid", "line"] as const)(
    "Given the look %s, then a screen reader hears nothing of it and it does not move",
    (look) => {
      const out = renderToStaticMarkup(<OutlineChart look={look} />);

      expect(out).toMatch(/^<\w+ aria-hidden="true"/);
      expect(out.replace(/<[^>]+>/g, "")).toBe("");
      expect(out).not.toMatch(/animate|transition/);
    },
  );
});

describe("@jovi/ui/web ProgressBar with steps", () => {
  it("Given 3 of 10, then ten steps show, three of them filled, and it is still one progress bar", () => {
    const out = renderToStaticMarkup(<ProgressBar steps label="7 more jobs" value={3} max={10} />);

    expect(out.match(/<span/g)).toHaveLength(10);
    expect(out.match(/bg-text-primary/g)).toHaveLength(3);
    expect(out.match(/role="progressbar"/g)).toHaveLength(1);
    expect(out).toContain('aria-valuenow="3"');
  });
});
