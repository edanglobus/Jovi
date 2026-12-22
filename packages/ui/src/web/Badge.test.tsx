// B342: the web Badge (Figma 287:36): a status dot and plain text, no fill.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Badge } from "./index";

describe("@jovi/ui/web Badge", () => {
  it("Given each tone, then a hidden dot in bg-status-<tone> (error uses status/danger) sits before a 12/500 text-text-secondary label, with no fill", () => {
    const tones = {
      success: "bg-status-success",
      warning: "bg-status-warning",
      error: "bg-status-danger",
      info: "bg-status-info",
      neutral: "bg-status-neutral",
    } as const;
    for (const [tone, dot] of Object.entries(tones)) {
      const out = renderToStaticMarkup(<Badge tone={tone as keyof typeof tones}>Done</Badge>);
      expect(out, tone).toMatch(
        new RegExp(
          `<span[^>]*aria-hidden="true"[^>]*${dot}|<span[^>]*${dot}[^>]*aria-hidden="true"`,
        ),
      );
      expect(out.indexOf(dot), tone).toBeLessThan(out.indexOf("Done"));
      expect(out, tone).toContain("text-caption");
      expect(out, tone).toContain("text-text-secondary");
      expect(out, tone).not.toMatch(/-bg\b|bg-bg-/);
    }
    expect(renderToStaticMarkup(<Badge>Open</Badge>)).toContain("bg-status-neutral");
  });
});
