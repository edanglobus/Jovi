// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { LegacyButton } from "../index";
import { colors } from "../tokens";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const variants = ["primary", "accent", "tinted", "ghost", "destructive", "outline"] as const;
const sizes = ["large", "medium", "small"] as const;

const rgb = (hex: string) => {
  const part = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16);
  return `rgba(${part(1)}, ${part(3)}, ${part(5)}, 1.00)`;
};

// Its look is held by the baseline components-button--variants, its types by door-types.test.tsx.
describe("@jovi/ui LegacyButton", () => {
  it("Given @jovi/ui, then LegacyButton has the props, variants and sizes Button had before", () => {
    const onPress = vi.fn();
    for (const variant of variants) {
      for (const size of sizes) {
        const view = mount(
          <LegacyButton label="Save" variant={variant} size={size} onPress={onPress} />,
        );
        press(view.one("button"));
        expect(view.host.textContent, `${variant} ${size}`).toBe("Save");
        view.done();
      }
    }
    expect(onPress).toHaveBeenCalledTimes(variants.length * sizes.length);

    const busy = mount(
      <LegacyButton label="Save" accessibilityLabel="Save the job" loading onPress={onPress} />,
    );
    press(busy.one("button"));
    expect(onPress).toHaveBeenCalledTimes(variants.length * sizes.length);
    expect(busy.one("button").getAttribute("aria-label")).toBe("Save the job");
    expect(busy.one("progressbar")).toBeTruthy();
    busy.done();
  });

  it("Given the phone's LegacyButton accent, when it renders, then it has the soft blue fill and its deep blue text, and tinted is white, so the two never look alike", () => {
    const looks = (["accent", "tinted"] as const).map((variant) => {
      const view = mount(<LegacyButton label="Save" variant={variant} onPress={vi.fn()} />);
      const button = view.one("button");
      const label = button.firstElementChild as Element;
      const look = {
        fill: getComputedStyle(button).backgroundColor,
        ink: getComputedStyle(label).color,
      };
      view.done();
      return look;
    });

    expect(looks[0]).toEqual({ fill: rgb(colors.accentFill), ink: rgb(colors.accentFillInk) });
    expect(looks[1]).toEqual({ fill: rgb(colors.surface), ink: rgb(colors.accent) });
  });
});
