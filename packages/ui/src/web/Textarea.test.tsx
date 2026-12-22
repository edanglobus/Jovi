// B328, spec 2026-12-22-2308-help-screens.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Textarea } from "./index";

const attr = (out: string, tag: string, name: string) =>
  out.match(new RegExp(`<${tag}[^>]*\\s${name}="([^"]*)"`))?.[1];

describe("@jovi/ui/web Textarea", () => {
  it("Given a label, then it names the field", () => {
    const out = renderToStaticMarkup(<Textarea label="Send feedback" />);

    expect(attr(out, "textarea", "id")).toBeTruthy();
    expect(attr(out, "label", "for")).toBe(attr(out, "textarea", "id"));
    expect(out).not.toContain("aria-invalid");
  });

  it("Given an error, then the field is invalid, described by it, and it is read out at once", () => {
    const out = renderToStaticMarkup(<Textarea label="Send feedback" error="Too long" />);

    expect(attr(out, "textarea", "aria-invalid")).toBe("true");
    expect(attr(out, "p", "id")).toBe(attr(out, "textarea", "aria-describedby"));
    expect(attr(out, "p", "role")).toBe("alert");
  });
});
