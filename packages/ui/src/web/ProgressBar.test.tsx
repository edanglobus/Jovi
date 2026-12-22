// Spec: agent-os/specs/2026-12-22-2301-get-started-card (The card): how far a checklist is.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProgressBar } from "./index";

describe("@jovi/ui/web ProgressBar", () => {
  it("Given 2 steps of 5 done, then the progress bar is at 2 of 5, named by its label, and shows no text of its own", () => {
    const out = renderToStaticMarkup(<ProgressBar label="Get started" value={2} max={5} />);

    expect(out.match(/role="progressbar"/g)).toHaveLength(1);
    expect(out).toContain('aria-label="Get started"');
    expect(out).toContain('aria-valuemin="0"');
    expect(out).toContain('aria-valuenow="2"');
    expect(out).toContain('aria-valuemax="5"');
    expect(out.replace(/<[^>]+>/g, "")).toBe("");
  });

  it("Given 2 of 5, then the filled part is 40% wide; none, 0%; all, 100%", () => {
    const widthAt = (value: number) =>
      renderToStaticMarkup(<ProgressBar label="Get started" value={value} max={5} />).match(
        /(?:width|inline-size):\s*([\d.]+%?)/,
      )?.[1];

    expect(widthAt(2)).toBe("40%");
    expect(widthAt(0)).toMatch(/^0%?$/);
    expect(widthAt(5)).toBe("100%");
  });
});
