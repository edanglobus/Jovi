// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378), "Components". Heights: visual/phone-detail.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { HeadCard } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const STEPS = ["Accepted", "On the way", "Arrived", "Done"];

describe("@jovi/ui HeadCard", () => {
  it("Given `HeadCard` actions, then each is a button with its label, and a press runs only its own", () => {
    const [directions, call, text] = [vi.fn(), vi.fn(), vi.fn()];
    const view = mount(
      <HeadCard
        title="Lockout"
        actions={[
          { label: "Directions", icon: "directions", onPress: directions },
          { label: "Call", icon: "phone", onPress: call },
          { label: "Text", icon: "message", onPress: text },
        ]}
      />,
    );
    const buttons = view.all("button");

    press(buttons[1] as HTMLElement);

    expect(buttons.map(readAloud)).toEqual(["Directions", "Call", "Text"]);
    expect([directions, call, text].map((each) => each.mock.calls.length)).toEqual([0, 1, 0]);
    view.done();
  });

  it('Given the steps, then a screen reader hears one line: "Step 2 of 4, On the way"', () => {
    const view = mount(
      <HeadCard
        steps={{ label: "Step 2 of 4, On the way", names: STEPS, current: 2 }}
        title="Lockout"
        line="Sarah Miller"
      />,
    );

    const heard = readAloud(view.host);

    expect(heard).toBe("Step 2 of 4, On the way Lockout Sarah Miller");
    for (const name of STEPS) expect(view.host.textContent).toContain(name);
    view.done();
  });

  it("Given no steps, line or actions, then only the title shows", () => {
    const view = mount(<HeadCard title="Lockout" />);

    expect(view.host.textContent).toBe("Lockout");
    expect(view.all("button")).toEqual([]);
    view.done();
  });
});
