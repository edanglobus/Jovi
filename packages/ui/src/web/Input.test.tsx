// B342: the web Input (Figma 287:36): 40 high, radius 8, a label always names it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const attr = (out: string, tag: string, name: string) =>
  out.match(new RegExp(`<${tag}[^>]*\\s${name}="([^"]*)"`))?.[1];

describe("@jovi/ui/web Input", () => {
  it('Given label="Search", then a <label> names the input; given hideLabel, then the label is visually hidden but still names it', () => {
    const out = html(<Input label="Search" placeholder="Search jobs" />);
    const id = attr(out, "input", "id");
    expect(id).toBeTruthy();
    expect(attr(out, "label", "for")).toBe(id);
    expect(out).toMatch(/<label[^>]*>Search<\/label>/);
    expect(out).not.toContain("sr-only");

    const hidden = html(<Input label="Search" hideLabel />);
    expect(hidden).toMatch(/<label[^>]*sr-only[^>]*>Search<\/label>/);
    expect(attr(hidden, "label", "for")).toBe(attr(hidden, "input", "id"));
  });

  it("Given the input, then it is 40 px high, radius 8, border-border-strong, with a focus:border-border-brand ring and placeholder:text-text-quaternary", () => {
    const input = html(<Input label="Name" />).match(/<input[^>]*>/)?.[0] ?? "";
    for (const name of [
      "h-10",
      "rounded-control",
      "border-border-strong",
      "focus:border-border-brand",
      "focus:ring-4",
      "focus:ring-focus-ring",
      "placeholder:text-text-quaternary",
      "box-border",
    ]) {
      expect(input, name).toContain(name);
    }
  });

  it("Given the web Input, then its placeholder is text-text-quaternary, not text-text-placeholder", () => {
    const out = html(<Input label="Search" placeholder="Search jobs" />);

    const input = out.match(/<input[^>]*>/)?.[0] ?? "";

    expect(input).toContain("placeholder:text-text-quaternary");
    expect(input).not.toContain("text-text-placeholder");
  });

  it('Given icon="search", then the icon sits at the start and the text is padded past it', () => {
    const out = html(<Input label="Search" icon="search" />);
    expect(out).toContain("lucide-search");
    expect(out).toContain("start-3");
    expect(out.match(/<input[^>]*>/)?.[0]).toContain("ps-10");
    expect(html(<Input label="Name" />).match(/<input[^>]*>/)?.[0]).not.toContain("ps-10");
  });

  it('Given error="Required", then the input is aria-invalid and described by the error text', () => {
    const out = html(<Input label="Name" error="Required" />);
    expect(attr(out, "input", "aria-invalid")).toBe("true");
    const described = attr(out, "input", "aria-describedby");
    expect(described).toBeTruthy();
    expect(out).toMatch(new RegExp(`<p[^>]*id="${described}"[^>]*>Required</p>`));
    expect(html(<Input label="Name" />)).not.toContain("aria-invalid");
  });

  it("Given a caller's aria-describedby and an error, then the input is described by both", () => {
    const out = html(<Input label="Name" aria-describedby="hint" error="Required" />);
    const id = attr(out, "input", "id");
    expect(attr(out, "input", "aria-describedby")).toBe(`hint ${id}-error`);
    expect(
      attr(html(<Input label="Name" aria-describedby="hint" />), "input", "aria-describedby"),
    ).toBe("hint");
  });

  // B449, spec 2026-12-22-2330-log-in-v4.
  it('Given Input size="lg", then the field is 48 px high with 16 px text; left out, it is 40 px as before', () => {
    const large = html(<Input label="Email" size="lg" />).match(/<input[^>]*>/)?.[0] ?? "";
    expect(large).toContain("h-12");
    expect(large).toMatch(/text-body[ "]/);
    expect(large).not.toContain("h-10");
    expect(large).not.toMatch(/ size=/);
    expect(html(<Input label="Email" />)).toContain("h-10");
  });

  it("Given Input with hint, then the input is described by the hint; with an error too, then the error replaces it", () => {
    const out = html(<Input label="Phone" hint="For your team to call you." />);
    const described = attr(out, "input", "aria-describedby");
    expect(out).toMatch(new RegExp(`<p[^>]*id="${described}"[^>]*>For your team to call you.</p>`));

    const wrong = html(<Input label="Phone" hint="For your team to call you." error="Too short" />);
    expect(wrong).not.toContain("For your team");
    expect(wrong).toMatch(
      new RegExp(`<p[^>]*id="${attr(wrong, "input", "aria-describedby")}"[^>]*>Too short</p>`),
    );
  });

  it("Given Input with labelEnd and end, then both show, and the label's own words stay the label alone", () => {
    const out = html(<Input label="Password" labelEnd={<a href="/x">Forgot?</a>} end="Show" />);
    expect(out).toMatch(/<label[^>]*>Password<\/label>/);
    // After the field in the page, so Tab goes from the name straight to the password.
    expect(out.indexOf("Forgot?")).toBeGreaterThan(out.indexOf("<input"));
    expect(out).toContain("Show");
  });

  it('Given Input with an error, then the error is read out at once (role="alert")', () => {
    expect(html(<Input label="Name" error="Required" />)).toMatch(
      /<p[^>]*role="alert"[^>]*>Required<\/p>/,
    );
  });
});
