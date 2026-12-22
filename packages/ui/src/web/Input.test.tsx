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

  it("Given the input, then it is 40 px high, radius 8, border-border-strong, with a focus:border-border-brand ring and placeholder:text-text-placeholder", () => {
    const input = html(<Input label="Name" />).match(/<input[^>]*>/)?.[0] ?? "";
    for (const name of [
      "h-10",
      "rounded-control",
      "border-border-strong",
      "focus:border-border-brand",
      "focus:ring-4",
      "focus:ring-focus-ring",
      "placeholder:text-text-placeholder",
      "box-border",
    ]) {
      expect(input, name).toContain(name);
    }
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
});
