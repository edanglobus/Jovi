// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { act } from "react";
import { AccessibilityInfo, View } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, press, readAloud, textElement } from "../../testing/phone";
import { Button } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

// Text comes from a value, as with `t()`: lint refuses raw text outside a <Text>.
const SAVE = "Save";
const ADD_PRICE = "Add price";

describe("@jovi/ui Button", () => {
  it("Given icon, then it is drawn before the label and is hidden from screen readers", () => {
    const view = mount(<Button icon="plus">{ADD_PRICE}</Button>);
    const button = view.one("button");
    const icon = button.querySelector(".lucide-plus");

    const order = icon?.compareDocumentPosition(textElement(button, "Add price")) ?? 0;

    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(readAloud(button)).toBe("Add price");
    expect(icon?.closest('[aria-hidden="true"]')).not.toBeNull();
    view.done();
  });

  it("Given a press, then onPress runs once; given disabled, then it does not run and the button is announced as disabled", () => {
    const onPress = vi.fn();
    const view = mount(<Button onPress={onPress}>{SAVE}</Button>);

    expect(readAloud(view.one("button"))).toBe("Save");
    press(view.one("button"));
    expect(onPress).toHaveBeenCalledTimes(1);

    view.show(
      <Button onPress={onPress} disabled>
        {SAVE}
      </Button>,
    );
    press(view.one("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(view.one("button").getAttribute("aria-disabled")).toBe("true");
    view.done();
  });

  it("Given a working button with a word for it, then the word changes and is read aloud", () => {
    const view = mount(
      <Button loading loadingLabel="Closing">
        {SAVE}
      </Button>,
    );

    expect(readAloud(view.one("button"))).toBe("Closing");
    view.done();
  });

  it("Given loading, then a spinner takes the icon's place, the label stays, a press does nothing and the button is announced as busy", () => {
    const onPress = vi.fn();
    const view = mount(
      <Button icon="plus" loading onPress={onPress}>
        {SAVE}
      </Button>,
    );
    const button = view.one("button");

    press(button);

    expect(button.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(button.querySelector(".lucide-plus")).toBeNull();
    expect(button.textContent).toBe("Save");
    expect(onPress).not.toHaveBeenCalled();
    expect(button.getAttribute("aria-busy")).toBe("true");
    view.done();
  });
});

/** A phone whose answer about reduced motion the test gives when it wants to. */
function fakePhone() {
  let answer: (reduced: boolean) => void = () => undefined;
  const asked = new Promise<boolean>((resolve) => {
    answer = resolve;
  });
  vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockReturnValue(asked);
  const listen = vi.spyOn(AccessibilityInfo, "addEventListener");
  return {
    answer: (reduced: boolean) => act(async () => answer(reduced)),
    listeners: () => listen.mock.calls.filter(([event]) => event === "reduceMotionChanged").length,
  };
}

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const key = (type: string) => new KeyboardEvent(type, { key: "Enter", bubbles: true });

/** The smallest scale the button has during a press (1 is no scale). */
async function scaleOfAPress(host: HTMLElement): Promise<number> {
  const button = host.querySelector<HTMLElement>('[role="button"]') as HTMLElement;
  const scales: number[] = [];
  const read = () => {
    const found = host.innerHTML.match(/scale\(([\d.]+)\)/);
    scales.push(found ? Number(found[1]) : 1);
  };
  // Enter presses in at once; a pointer has a delay.
  act(() => button.dispatchEvent(key("keydown")) as unknown as undefined);
  for (let i = 0; i < 10; i += 1) {
    await wait(50);
    read();
  }
  act(() => button.dispatchEvent(key("keyup")) as unknown as undefined);
  await wait(500);
  return Math.min(...scales);
}

describe("@jovi/ui Button press motion", () => {
  // What the app knows about reduced motion lives as long as the app: each test starts a new one.
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.restoreAllMocks());

  it("Given the phone has not yet said if reduced motion is on, when a Button is pressed, then its scale stays at 100%", async () => {
    const phone = fakePhone();
    const door = await import("../index");
    const view = mount(<door.Button>{SAVE}</door.Button>);

    const before = await scaleOfAPress(view.host);
    await phone.answer(false);
    const after = await scaleOfAPress(view.host);

    expect(before).toBe(1);
    // Proves the scale is seen here: once the phone said no, the same press moves.
    expect(after).toBeLessThan(0.98);
    view.done();
  });

  it("Given many Buttons on a screen, then the app listens for reduced motion once", async () => {
    const phone = fakePhone();
    const door = await import("../index");

    const view = mount(
      <View>
        {["One", "Two", "Three", "Four"].map((label) => (
          <door.Button key={label}>{label}</door.Button>
        ))}
      </View>,
    );
    await phone.answer(false);

    expect(view.all("button")).toHaveLength(4);
    expect(phone.listeners()).toBe(1);
    view.done();
  });
});
