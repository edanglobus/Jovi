// @vitest-environment happy-dom
// The web Button (B342), white Apple style (B364, Figma 287:448). Server markup for classes,
// happy-dom for clicks. Focus and reduced motion run in a real browser: visual/keys.spec.ts.
import { tokens } from "@jovi/tokens";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button, type ButtonProps } from "./index";
import * as layer from "./layer";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const VARIANTS = ["primary", "secondary", "tertiary", "destructive"] as const;
const SIZES = ["sm", "md", "xl"] as const;

/** The class names on the button itself, whole names only. */
function classes(props: ButtonProps): string[] {
  const list = /^<button[^>]*class="([^"]*)"/.exec(html(<Button {...props}>Save</Button>))?.[1];
  return (list ?? "").split(" ");
}

/** The label's weight: its own `font-*` class, else the one its text token brings. */
function labelWeight(list: string[]): number | undefined {
  if (list.includes("font-medium") || list.includes("font-[500]")) return 500;
  if (list.includes("font-semibold") || list.includes("font-[600]")) return 600;
  if (list.includes("text-label")) return Number(tokens.text.label.fontWeight);
  return list.includes("text-body") ? Number(tokens.text.body.fontWeight) : undefined;
}

const shadows = (list: string[]) => list.filter((name) => /^shadow-(?!none$)/.test(name));
const fills = (list: string[]) =>
  list.filter((name) => name.startsWith("bg-") && name !== "bg-transparent");

describe("@jovi/ui/web Button", () => {
  it("Given <Button>Save</Button>, then it is primary and md: blue bg-action-primary with a white 600 label and a shadow", () => {
    const out = html(<Button>Save</Button>);
    const list = classes({});

    expect(out).toMatch(/^<button[^>]*type="button"/);
    expect(out).toContain(">Save<");
    expect(list).toEqual(classes({ variant: "primary", size: "md" }));
    expect(fills(list)).toEqual(["bg-action-primary"]);
    expect(list).toEqual(expect.arrayContaining(["border", "border-transparent", "h-10"]));
    expect(list).toContain("text-text-on-action");
    expect(labelWeight(list)).toBe(600);
    expect(shadows(list)).toHaveLength(1);
  });

  it('Given variant="secondary", then it is bg-bg-surface with border-border-strong, a text-text-secondary 500 label and a shadow', () => {
    const list = classes({ variant: "secondary" });

    expect(fills(list)).toEqual(["bg-bg-surface"]);
    expect(list).toEqual(expect.arrayContaining(["border", "border-border-strong"]));
    expect(list).toContain("text-text-secondary");
    expect(labelWeight(list)).toBe(500);
    expect(shadows(list)).toHaveLength(1);
    expect(shadows(list)).not.toEqual(shadows(classes({ variant: "primary" })));
  });

  it('Given variant="tertiary", then it has no fill, no visible border, no shadow and a text-text-link 600 label', () => {
    const list = classes({ variant: "tertiary" });

    expect(fills(list)).toEqual([]);
    expect(list).toContain("bg-transparent");
    expect(list.filter((name) => name.startsWith("border-"))).toEqual(["border-transparent"]);
    expect(shadows(list)).toEqual([]);
    expect(list).toContain("text-text-link");
    expect(labelWeight(list)).toBe(600);
  });

  // Unchanged look, so this one is green before the restyle too: it guards against drift.
  it('Given variant="destructive", then it keeps bg-action-destructive, white 600 label and hover bg-action-destructive-pressed, with no shadow', () => {
    const list = classes({ variant: "destructive" });

    expect(fills(list)).toEqual(["bg-action-destructive"]);
    expect(list).toContain("text-text-on-action");
    expect(labelWeight(list)).toBe(600);
    expect(list).toContain("hover:bg-action-destructive-pressed");
    expect(shadows(list)).toEqual([]);
  });

  it("Given sizes sm, md and xl, then every variant is 36, 40 and 48 px high and pill shaped, and keeps its own label weight (secondary 500, the others 600)", () => {
    const heights = { sm: "h-9", md: "h-10", xl: "h-12" };

    for (const variant of VARIANTS) {
      for (const size of SIZES) {
        const list = classes({ variant, size });
        const name = `${variant} ${size}`;

        expect(list, name).toEqual(expect.arrayContaining([heights[size], "rounded-full"]));
        expect(labelWeight(list), name).toBe(variant === "secondary" ? 500 : 600);
      }
    }
  });

  it("Given hover or press, then primary fills with the darker blue, secondary with bg-bg-selected, both keep their border, and tertiary fills with bg-bg-brand-subtle", () => {
    const fill = {
      primary: "bg-action-primary-hover",
      secondary: "bg-bg-selected",
      tertiary: "bg-bg-brand-subtle",
    };

    for (const variant of ["primary", "secondary", "tertiary"] as const) {
      const list = classes({ variant });
      const changes = list.filter((name) => /^(hover|active):(bg|border)-/.test(name));

      // Only the fill changes, so the border stays. Press has its own: a touch screen has no hover.
      expect(changes.sort(), variant).toEqual([
        `active:${fill[variant]}`,
        `hover:${fill[variant]}`,
      ]);
    }
  });

  it('Given icon="plus", then it renders the Lucide plus before the label, hidden from screen readers', () => {
    const out = html(<Button icon="plus">New job</Button>);
    expect(out).toContain("lucide-plus");
    expect(out.indexOf("lucide-plus")).toBeLessThan(out.indexOf("New job"));
    expect(out).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it("Given a pressed button of any variant, then it scales to 97% on the spring from layer.ts", () => {
    // The spring moves scale, takes 350 ms and goes a little past its end (a number above 1).
    const spring = Object.values(layer).find(
      (value) =>
        value.includes("scale") && value.includes("350") && /(cubic-bezier|linear)\(/.test(value),
    );

    expect(spring, "a press spring in layer.ts").toBeDefined();
    expect(spring).toMatch(/[(,_]1\.\d/);
    for (const variant of VARIANTS) {
      const list = classes({ variant });
      expect(list, variant).toContain("active:scale-[0.97]");
      expect(list, variant).toEqual(expect.arrayContaining(spring?.split(" ") ?? []));
    }
  });

  it("Given any button, then it has the brand focus ring on keyboard focus only, and no press scale or transition under reduced motion", () => {
    for (const variant of VARIANTS) {
      const list = classes({ variant });

      expect(list, variant).toEqual(
        expect.arrayContaining([
          "focus-visible:ring-4",
          "focus-visible:ring-focus-ring",
          "outline-none",
          "motion-reduce:active:scale-100",
          "motion-reduce:transition-none",
        ]),
      );
    }
  });

  it("Given disabled, then primary is gray and not faded, secondary and tertiary are at 45% and destructive at 50%, and a click does not call onClick", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onClick = vi.fn();
    const root = createRoot(host);
    act(() =>
      root.render(
        <>
          <Button onClick={onClick}>On</Button>
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} onClick={onClick} disabled>
              Off
            </Button>
          ))}
        </>,
      ),
    );
    const [on, ...off] = [...host.querySelectorAll("button")];

    act(() => {
      for (const button of off) button.click();
    });
    const callsWhenOff = onClick.mock.calls.length;
    act(() => on?.click());
    const opacity = off.map((button) =>
      [...button.classList].filter((name) => name.startsWith("disabled:opacity-")),
    );
    act(() => root.unmount());
    host.remove();

    expect(callsWhenOff).toBe(0);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(opacity).toEqual([
      ["disabled:opacity-100"],
      ["disabled:opacity-45"],
      ["disabled:opacity-45"],
      ["disabled:opacity-50"],
    ]);
  });

  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 12 and 14
  it("Given the main button is off, then it is gray and not faded", () => {
    const list = classes({ disabled: true });

    expect(list).toEqual(
      expect.arrayContaining(["disabled:bg-border-default", "disabled:text-text-tertiary"]),
    );
  });

  it("Given a working button, then a spinner takes the icon's place, the word changes and a press does nothing", () => {
    const host = document.createElement("div");
    const onClick = vi.fn();
    const root = createRoot(host);
    act(() =>
      root.render(
        <Button icon="check" loading loadingLabel="Closing" onClick={onClick}>
          Close job
        </Button>,
      ),
    );
    const button = host.querySelector("button");
    act(() => button?.click());
    const seen = [button?.textContent, button?.getAttribute("aria-busy"), button?.disabled];
    act(() => root.unmount());

    expect(seen).toEqual(["Closing", "true", false]);
    expect(button?.getAttribute("aria-disabled")).toBe("true");
    expect(
      html(
        <Button icon="check" loading>
          {"Save"}
        </Button>,
      ),
    ).not.toContain("lucide-check");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("Given disabled and loading together, then it is a working button, not an off one", () => {
    const out = html(
      <Button disabled loading loadingLabel="Saving" aria-label="Save the notes">
        Save
      </Button>,
    );

    expect(out).not.toMatch(/ disabled=/);
    expect(out).not.toContain("Save the notes");
    expect(out).toContain('aria-busy="true"');
  });
});
