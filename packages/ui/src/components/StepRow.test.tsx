// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2301-get-started-card (The card): one step of the phone checklist.
// Design: design/v4/v0-release/phone-get-started.png (294:732).
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { Button, StepRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const CHEVRON = ".lucide-chevron-right";
const CHECK = ".lucide-check";
const STRUCK = '[data-class~="line-through"]';

// Text comes from a value, as with `t()`: lint refuses raw text outside a <Text>.
const START = "Start";

describe("@jovi/ui StepRow", () => {
  it("Given a done step, then it is marked done (phone: struck through, read aloud as done) and opens nothing", () => {
    const onPress = vi.fn();
    const view = mount(
      <StepRow
        number={2}
        title="Invite your first tech"
        done
        label="Invite your first tech, done"
        onPress={onPress}
      />,
    );

    const struck = view.host.querySelector(STRUCK);

    expect(struck?.textContent).toBe("Invite your first tech");
    expect(view.host.querySelector(CHECK)).not.toBeNull();
    // The check takes the number's place.
    expect(view.host.textContent).toBe("Invite your first tech");
    expect(readAloud(view.host)).toBe("Invite your first tech, done");
    expect(view.all("button")).toEqual([]);
    expect(view.host.querySelector(CHEVRON)).toBeNull();
    view.done();
  });

  it("Given a later open step, then the whole row is one button with its number and a chevron, not struck through, and a press runs onPress once", () => {
    const onPress = vi.fn();
    const view = mount(<StepRow number={4} title="Close your first job" onPress={onPress} />);
    const row = view.one("button");

    press(row);

    expect(row.textContent).toBe("4Close your first job");
    expect(readAloud(row)).toContain("Close your first job");
    expect(row.querySelector(CHEVRON)).not.toBeNull();
    expect(view.host.querySelector(STRUCK)).toBeNull();
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given the next step with Start as end, then Start is the only button, its name also says the step, and there is no chevron", () => {
    const start = vi.fn();
    const view = mount(
      <StepRow
        number={3}
        title="Create your first job"
        end={
          <Button size="sm" aria-label="Start: Create your first job" onPress={start}>
            {START}
          </Button>
        }
      />,
    );
    const button = view.one("button");

    press(button);

    expect(button.textContent).toBe("Start");
    expect(readAloud(button)).toBe("Start: Create your first job");
    expect(view.host.querySelector(CHEVRON)).toBeNull();
    expect(start).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a step the person can't open, then the step shows without a button or link", () => {
    const view = mount(<StepRow number={5} title="Settle up with a tech" />);

    expect(view.host.textContent).toBe("5Settle up with a tech");
    expect(
      view.host.querySelectorAll('[role="button"], [role="link"], [tabindex="0"]'),
    ).toHaveLength(0);
    expect(view.host.querySelector(CHEVRON)).toBeNull();
    view.done();
  });
});
