// B449, spec 2026-12-22-2330-log-in-v4: one line in a form, gray or an error.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FormNote } from "./index";

describe("@jovi/ui/web FormNote", () => {
  it('Given FormNote, then it is a gray line; with tone="error", then red and read out at once', () => {
    const note = renderToStaticMarkup(<FormNote>Resend in 0:24</FormNote>);
    expect(note).toContain("Resend in 0:24");
    expect(note).not.toContain("role=");

    const error = renderToStaticMarkup(<FormNote tone="error">Try again</FormNote>);
    expect(error).toContain('role="alert"');
    expect(error).toContain("text-status-danger");
  });
});
