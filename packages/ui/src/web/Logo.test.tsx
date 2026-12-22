// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Logo). Brand square with the first letter,
// word 18/600 ink.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Logo } from "./index";

describe("@jovi/ui/web Logo", () => {
  it('Given `Logo label="Servlex"`, then the brand square and the word "Servlex" show, named once for screen readers', () => {
    const out = renderToStaticMarkup(<Logo label="Servlex" />);

    expect(out).toMatch(/<[a-z]+\b[^>]*\bbg-(fg-brand|brand-\d+)\b[^>]*>/);
    expect(out).toMatch(/aria-hidden="true"[^>]*>\s*S\s*</);
    expect(out).toMatch(/>Servlex</);
    // Read once: the word or one aria-label, never both.
    expect((out.match(/Servlex/g) ?? []).length).toBe(1);
  });

  // B449, spec 2026-12-22-2330-log-in-v4.
  it("Given Logo with mark, then the picture takes the square's place and the word is still read once", () => {
    const out = renderToStaticMarkup(<Logo label="Servlex" mark="/mark.svg" />);

    expect(out).toMatch(/<img[^>]*src="\/mark.svg"/);
    expect(out).toMatch(/<img[^>]*alt=""/);
    expect(out).not.toContain("bg-fg-brand");
    expect((out.match(/Servlex/g) ?? []).length).toBe(1);
  });
});
