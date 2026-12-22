// B334: the web Textarea has the Input's label, error and hint rules.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input, Textarea } from "./index";

describe("@jovi/ui/web Textarea", () => {
  it("Given a label and a hint, then the label names the field and the hint describes it", () => {
    const out = renderToStaticMarkup(<Textarea label="Note" hint="The customer sees it" />);

    const id = out.match(/<textarea[^>]*\sid="([^"]*)"/)?.[1];
    expect(id).toBeTruthy();
    expect(out).toContain(`for="${id}"`);
    expect(out).toContain(`aria-describedby="${id}-hint"`);
    expect(out).not.toContain("aria-invalid");
  });

  it("Given an error, then it takes the hint's place, is read out and marks the field", () => {
    const out = renderToStaticMarkup(<Textarea label="Note" hint="The hint" error="Too long" />);

    expect(out).toContain('aria-invalid="true"');
    expect(out).toMatch(/<p[^>]*role="alert"[^>]*>Too long<\/p>/);
    expect(out).not.toContain("The hint");
    const id = out.match(/<p[^>]*\sid="([^"]*)"/)?.[1];
    expect(id).toBeTruthy();
    expect(out.match(/<textarea[^>]*>/)?.[0]).toContain(`aria-describedby="${id}"`);
  });
});

describe("@jovi/ui/web Input align", () => {
  it('Given align="end", then its text sits at the end; without it, at the start', () => {
    const end = renderToStaticMarkup(<Input label="Price" align="end" />);
    const start = renderToStaticMarkup(<Input label="Price" />);

    expect(end.match(/<input[^>]*>/)?.[0]).toContain("text-end");
    expect(start.match(/<input[^>]*>/)?.[0]).not.toContain("text-end");
  });
});
