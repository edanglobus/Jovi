// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Logo). Brand square with the first letter,
// word 18/600 ink.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Logo } from "./index";

describe("@jovi/ui/web Logo", () => {
  it('Given `Logo label="jovi"`, then the brand square and the word "jovi" show, named once for screen readers', () => {
    const out = renderToStaticMarkup(<Logo label="jovi" />);

    expect(out).toMatch(/<[a-z]+\b[^>]*\bbg-(fg-brand|brand-\d+)\b[^>]*>/);
    expect(out).toMatch(/aria-hidden="true"[^>]*>\s*[jJ]\s*</);
    expect(out).toMatch(/>jovi</);
    // Read once: the word or one aria-label, never both.
    expect((out.match(/jovi/g) ?? []).length).toBe(1);
  });
});
