// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378), "Components". Heights: visual/phone-detail.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { keepPhoneProps, mount, press, readAloud } from "../../testing/phone";
import { Badge, HeadCard } from "../index";

/** The person's text size; react-native-web always says 1. */
const text = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock("react-native", async (original) => ({
  ...keepPhoneProps(await original<object>()),
  useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, ...text }),
}));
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

  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 18
  it("Given large text, then only the step they are on is written, with its place among the steps", () => {
    text.fontScale = 1.5;
    const view = mount(
      <HeadCard
        steps={{ label: "Step 2 of 4, On the way", names: STEPS, current: 2 }}
        title="Lockout"
      />,
    );
    text.fontScale = 1;

    expect(view.host.textContent).toBe("Step 2 of 4, On the wayLockout");
    expect(readAloud(view.host)).toBe("Step 2 of 4, On the way Lockout");
    view.done();
  });

  // Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B485)
  it("Given an `end`, then it is read right after the title, before the line", () => {
    const status = "Draft";
    const view = mount(
      <HeadCard title="Estimate E-1007" end={<Badge>{status}</Badge>} line="Sarah Miller" />,
    );

    expect(readAloud(view.host)).toBe("Estimate E-1007 Draft Sarah Miller");
    view.done();
  });

  // Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563)
  it("Given an `amount`, then it is read after the title and its end, before the line", () => {
    const view = mount(
      <HeadCard
        title="Invoice 1042"
        end={<Badge>{"Unpaid"}</Badge>}
        amount="$469.81"
        line="due on receipt"
      />,
    );

    expect(readAloud(view.host)).toBe("Invoice 1042 Unpaid $469.81 due on receipt");
    view.done();
  });

  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 1
  it("Given a `place`, then its street and its city are read after the line, before the actions", () => {
    const view = mount(
      <HeadCard
        title="Lockout"
        line="Sarah Miller"
        place={{ street: "12 Oak St", city: "Austin, TX 78701" }}
        actions={[{ label: "Directions", icon: "directions", onPress: vi.fn() }]}
      />,
    );

    expect(readAloud(view.host)).toBe("Lockout Sarah Miller 12 Oak St Austin, TX 78701 Directions");
    view.done();
  });

  it("Given no steps, line or actions, then only the title shows", () => {
    const view = mount(<HeadCard title="Lockout" />);

    expect(view.host.textContent).toBe("Lockout");
    expect(view.all("button")).toEqual([]);
    view.done();
  });
});
