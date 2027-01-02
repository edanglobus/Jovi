// Spec: agent-os/specs/2026-12-23-2345-web-v4-last-parts (Error, loading and banner; Share choices
// and stepper).
import { join } from "node:path";
import { Button } from "@jovi/ui/web";
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cssRules, declared, focusRules } from "../../../test/css-rules";
import { t } from "../../i18n";
import {
  Banner,
  type BannerType,
  ErrorState,
  LoadingState,
  PercentStepper,
  type ShareChoice,
  ShareChoices,
} from ".";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const rules = cssRules(join(import.meta.dirname, "ui.css"));

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (node: ReactNode) => act(() => root.render(node));
const press = (element: HTMLElement | null | undefined) => act(() => element?.click());
const all = <E extends Element = HTMLElement>(selector: string, inside: ParentNode = host) => [
  ...inside.querySelectorAll<E>(selector),
];
const buttonNamed = (name: string, inside: ParentNode = host) =>
  all<HTMLButtonElement>("button", inside).find(
    (one) => one.textContent?.trim() === name || one.getAttribute("aria-label") === name,
  );
const radios = (inside: ParentNode = host) => all<HTMLInputElement>('input[type="radio"]', inside);
/** The classes the v4 Button gives this variant and size. */
const v4Button = (variant: "primary" | "secondary", size: "sm" | "md" | "xl") =>
  renderToString(
    <Button variant={variant} size={size}>
      x
    </Button>,
  )
    .match(/class="([^"]*)"/)?.[1]
    ?.replaceAll("&amp;", "&");

describe("Error, loading and banner", () => {
  it('Given ErrorState, then a `role="alert"` box holds the title as an h2, the body and a v4 primary "Try again" that runs `onRetry`, and no icon', () => {
    const onRetry = vi.fn();

    show(<ErrorState onRetry={onRetry} />);
    const box = host.querySelector('[role="alert"]');
    const retry = buttonNamed(t("ui.error.retry"), box ?? host);
    press(retry);

    expect(box?.querySelector("h2")?.textContent).toBe(t("ui.error.title"));
    expect(box?.textContent).toContain(t("ui.error.body"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(box?.querySelector("svg")).toBeNull();
    expect([v4Button("primary", "sm"), v4Button("primary", "md")]).toContain(retry?.className);
  });

  it("Given ErrorState with its own title and body, then those show in place of the default ones", () => {
    show(<ErrorState onRetry={() => undefined} title="Jobs couldn't load" body="Try later." />);

    expect(host.querySelector("h2")?.textContent).toBe("Jobs couldn't load");
    expect(host.textContent).toContain("Try later.");
    expect(host.textContent).not.toContain(t("ui.error.title"));
    expect(host.textContent).not.toContain(t("ui.error.body"));
  });

  it('Given LoadingState, then the status line ("Loading…", or its `label`) and three `data-skeleton` blocks show with no inline style', () => {
    show(<LoadingState />);
    const plain = host.querySelector('[role="status"]')?.textContent;
    show(<LoadingState label="Loading jobs…" />);

    expect(plain).toBe("Loading…");
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Loading jobs…");
    expect(all("[data-skeleton]")).toHaveLength(3);
    expect(all("[style]")).toHaveLength(0);
  });

  it("Given a person who asked for less motion, then the web build's css stops the skeleton's pulse", () => {
    show(<LoadingState />);
    const block = host.querySelector("[data-skeleton]") as Element;

    const stops = rules.filter(
      (rule) =>
        /prefers-reduced-motion:\s*reduce/.test(rule.at) &&
        block.matches(rule.selector) &&
        /^none\b/.test(rule.body.get("animation") ?? rule.body.get("animation-name") ?? ""),
    );

    expect(stops).not.toHaveLength(0);
  });

  const looks: [BannerType, string, string | null][] = [
    ["info", "--color-status-info-bg", "--color-status-info"],
    ["warning", "--color-status-warning-bg", "--color-status-warning"],
    ["error", "--color-status-danger-bg", "--color-status-danger"],
    ["success", "--color-status-success-bg", "--color-status-success"],
    // The spec names no icon color for offline.
    ["offline", "--color-bg-selected", null],
  ];

  it.each(looks)(
    "Given each Banner type, then it shows its icon, title, body and that type's v4 colors, and a v4 secondary button that runs the action, off when `disabled`: %s",
    (type, fill, ink) => {
      const onPress = vi.fn();
      const banner = (disabled: boolean) => (
        <Banner
          type={type}
          title="No tech has accepted yet"
          body="Offered to 3 techs 4 min ago."
          action={{ label: "Resend", onPress, disabled }}
        />
      );

      show(banner(false));
      const box = host.firstElementChild as HTMLElement;
      const button = buttonNamed("Resend");
      press(button);
      show(banner(true));
      press(buttonNamed("Resend"));

      const icon = box.querySelector("svg");
      expect(box.textContent).toContain("No tech has accepted yet");
      expect(box.textContent).toContain("Offered to 3 techs 4 min ago.");
      expect(icon).not.toBeNull();
      expect(declared(rules, box, "background", "background-color")).toEqual([`var(${fill})`]);
      if (ink) {
        let colored: Element | null = icon;
        while (colored && declared(rules, colored, "color").length === 0) {
          colored = colored.parentElement;
        }
        expect(colored && declared(rules, colored, "color").at(-1)).toBe(`var(${ink})`);
      }
      expect(button?.className).toBe(v4Button("secondary", "sm"));
      expect(buttonNamed("Resend")?.disabled).toBe(true);
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );

  it("Given an error or offline Banner, then its role is `alert`; given info, warning or success, then `status`", () => {
    const roles = looks.map(([type]) => {
      show(<Banner type={type} title="Title" body="Body" />);
      return [type, host.firstElementChild?.getAttribute("role")];
    });

    expect(Object.fromEntries(roles)).toEqual({
      info: "status",
      warning: "status",
      error: "alert",
      success: "status",
      offline: "alert",
    });
  });
});

function Choices({
  start = "default",
  disabled,
  onDefault,
  onCustom,
  onStep,
}: {
  start?: "default" | "custom";
  disabled?: boolean;
  onDefault?: () => void;
  onCustom?: () => void;
  onStep?: (delta: number) => void;
}) {
  const [kind, setKind] = useState(start);
  const choice: ShareChoice =
    kind === "custom" ? { kind: "custom", percent: 40 } : { kind: "default" };
  return (
    <ShareChoices
      choice={choice}
      defaultTitle="Business default"
      customTitle="Only for Luis"
      defaultLine="35% of each job"
      customLine="A share only for them"
      disabled={disabled}
      onPickDefault={() => {
        onDefault?.();
        setKind("default");
      }}
      onPickCustom={() => {
        onCustom?.();
        setKind("custom");
      }}
      onStep={onStep ?? (() => undefined)}
    />
  );
}

const lower = () => t("ui.percent.lower");
const raise = () => t("ui.percent.raise");

describe("Share choices and stepper", () => {
  it("Given ShareChoices, then two native radios in one group carry the same names and lines as before, the picked one is checked, and a press on the other runs its pick once", () => {
    const onDefault = vi.fn();
    const onCustom = vi.fn();

    show(<Choices onDefault={onDefault} onCustom={onCustom} />);
    const [first, second] = radios();
    const names = radios().map((one) => one.closest("label")?.textContent);
    const checked = radios().map((one) => one.checked);
    press(second);

    expect(radios()).toHaveLength(2);
    expect(first?.name).toBe(second?.name);
    expect(names).toEqual([
      `${t("team.member.default")} 35% of each job`,
      `${t("team.member.custom", { name: "Luis" })} A share only for them`,
    ]);
    expect(checked).toEqual([true, false]);
    expect(radios().map((one) => one.checked)).toEqual([false, true]);
    expect(onCustom).toHaveBeenCalledTimes(1);
    expect(onDefault).not.toHaveBeenCalled();
  });

  it("Given two ShareChoices on one page, then a pick in one leaves the other as it was", () => {
    show(
      <>
        <Choices />
        <Choices />
      </>,
    );
    const [, pick, otherDefault, otherCustom] = radios();

    press(pick);

    expect(pick?.name).not.toBe(otherDefault?.name);
    expect(pick?.checked).toBe(true);
    expect(otherDefault?.checked).toBe(true);
    expect(otherCustom?.checked).toBe(false);
  });

  it('Given the own share is picked, then "Lower share", "40%" and "Raise share" show in its card; given the default, then no stepper shows', () => {
    show(<Choices start="custom" />);
    const label = radios()[1]?.closest("label");
    const card = label?.parentElement as HTMLElement;
    const inCard = [buttonNamed(lower(), card), buttonNamed(raise(), card), card.textContent];
    press(radios()[0]);

    expect(lower()).toBe("Lower share");
    expect(raise()).toBe("Raise share");
    expect(inCard[0]).toBeDefined();
    expect(inCard[1]).toBeDefined();
    expect(inCard[2]).toContain("40%");
    expect(card.contains(radios()[0] ?? null)).toBe(false);
    expect(buttonNamed(lower())).toBeUndefined();
    expect(buttonNamed(raise())).toBeUndefined();
  });

  it("Given ShareChoices is `disabled`, then both radios and both steps are off", () => {
    show(<Choices start="custom" disabled />);

    expect(radios().map((one) => one.disabled)).toEqual([true, true]);
    expect(buttonNamed(lower())?.disabled).toBe(true);
    expect(buttonNamed(raise())?.disabled).toBe(true);
  });

  it("Given PercentStepper, when − or + is pressed, then `onStep` runs with -1 or 1", () => {
    const onStep = vi.fn();

    show(<PercentStepper percent={40} onStep={onStep} />);
    press(buttonNamed(lower()));
    press(buttonNamed(raise()));

    expect(onStep.mock.calls).toEqual([[-1], [1]]);
    // The look (shape.md): each step has a focus ring of its own.
    for (const button of all("button")) {
      expect(focusRules(rules, button), button.getAttribute("aria-label") ?? "").not.toHaveLength(
        0,
      );
    }
  });
});
