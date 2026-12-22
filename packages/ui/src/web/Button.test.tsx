// @vitest-environment happy-dom
// B342: the web Button (Figma 287:36). Server markup for classes, happy-dom for clicks.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./index";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("@jovi/ui/web Button", () => {
  it("Given <Button>Save</Button>, then it is a type=button pill, primary (ink) and md (40)", () => {
    const out = html(<Button>Save</Button>);
    expect(out).toMatch(/^<button[^>]*type="button"/);
    expect(out).toContain("rounded-full");
    expect(out).toContain("bg-action-primary");
    expect(out).toContain("h-10");
    expect(out).toContain(">Save<");
  });

  it("Given each variant, then it uses its v4 classes, each with its hover class", () => {
    const primary = html(<Button variant="primary">A</Button>);
    expect(primary).toContain("bg-action-primary");
    expect(primary).toContain("hover:bg-action-primary-hover");
    expect(primary).toContain("text-text-on-action");

    const secondary = html(<Button variant="secondary">A</Button>);
    expect(secondary).toContain("bg-bg-surface");
    expect(secondary).toContain("border-border-default");
    expect(secondary).toContain("hover:bg-bg-hover");

    const tertiary = html(<Button variant="tertiary">A</Button>);
    expect(tertiary).toContain("bg-transparent");
    expect(tertiary).toContain("hover:bg-bg-selected");

    const destructive = html(<Button variant="destructive">A</Button>);
    expect(destructive).toContain("bg-action-destructive");
    expect(destructive).toContain("hover:bg-action-destructive-pressed");
  });

  it("Given sizes sm, md and xl, then the heights are 36, 40 and 48 px (h-9, h-10, h-12)", () => {
    expect(html(<Button size="sm">A</Button>)).toContain("h-9");
    expect(html(<Button size="md">A</Button>)).toContain("h-10");
    expect(html(<Button size="xl">A</Button>)).toContain("h-12");
  });

  it('Given icon="plus", then it renders the Lucide plus before the label, hidden from screen readers', () => {
    const out = html(<Button icon="plus">New job</Button>);
    expect(out).toContain("lucide-plus");
    expect(out.indexOf("lucide-plus")).toBeLessThan(out.indexOf("New job"));
    expect(out).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("Given any button, then it has the brand focus ring on keyboard focus only, presses to 97% (off under reduced motion) and is 50% when disabled", () => {
    const out = html(<Button disabled>A</Button>);
    expect(out).toContain("focus-visible:ring-4");
    expect(out).toContain("focus-visible:ring-focus-ring");
    expect(out).toContain("outline-none");
    expect(out).toContain("active:scale-[0.97]");
    expect(out).toContain("motion-reduce:active:scale-100");
    expect(out).toContain("disabled:opacity-50");
    expect(out).toContain("disabled");
  });

  it("Given a click on a disabled button, then onClick is not called", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onClick = vi.fn();
    const root = createRoot(host);
    act(() =>
      root.render(
        <>
          <Button onClick={onClick}>On</Button>
          <Button onClick={onClick} disabled>
            Off
          </Button>
        </>,
      ),
    );
    const [on, off] = [...host.querySelectorAll("button")];
    act(() => off?.click());
    expect(onClick).not.toHaveBeenCalled();
    act(() => on?.click());
    expect(onClick).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
    host.remove();
  });
});
