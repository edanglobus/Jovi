// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B959, pictures 18 and 19).
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { AskCard, FieldCard, Input, NewGroups, PasswordInput, PhoneInput } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const form = (
  <FieldCard>
    <Input label="Email" value="dani@example.com" error="Enter a valid email." />
    <PasswordInput label="Password" showLabel="Show" hideLabel="Hide" value="secret" />
    <PhoneInput label="Phone" value="718-555-0142" onChangeText={() => undefined} disabled />
  </FieldCard>
);
const namesOf = (view: ReturnType<typeof mount>) =>
  [...view.host.querySelectorAll("input")].map((one) => one.getAttribute("aria-label"));

describe("@jovi/ui FieldCard", () => {
  it("Given a page of the new look, then its fields are rows of one card, named, with their error and Show", () => {
    const view = mount(<NewGroups>{form}</NewGroups>);

    expect(view.host.querySelectorAll('[data-class*="rounded-sheet"]')).toHaveLength(1);
    expect(view.host.querySelectorAll('[data-class*="rounded-card"]')).toHaveLength(0);
    expect(namesOf(view)).toEqual(["Email", "Password", "Phone"]);
    expect(view.one("alert").textContent).toBe("Enter a valid email.");
    expect(view.host.querySelector('[aria-label="Show, Password"]')).not.toBeNull();
    expect(view.host.querySelectorAll("input")[2]?.getAttribute("aria-disabled")).toBe("true");
    view.done();
  });

  it("Given a page of today, then the same form keeps a box around each field", () => {
    const view = mount(form);

    expect(view.host.querySelectorAll('[data-class*="rounded-sheet"]')).toHaveLength(0);
    expect(view.host.querySelectorAll('[data-class*="rounded-card"]')).toHaveLength(3);
    expect(namesOf(view)).toEqual(["Email", "Password", "Phone"]);
    view.done();
  });
});

describe("@jovi/ui AskCard", () => {
  const title = "Waiting for Holly's answer";

  it("Given two answers, then each is a button under what it waits for", () => {
    const yes = vi.fn();
    const no = vi.fn();
    const view = mount(
      <AskCard
        title={title}
        line="Sent Dec 28"
        answers={{
          main: { label: "Holly said yes", onPress: yes },
          second: { label: "Holly said no", onPress: no },
        }}
      />,
    );
    const [first, second] = view.host.querySelectorAll('[role="button"], button');
    press(second as HTMLElement);

    expect(first?.textContent).toBe("Holly said yes");
    expect([yes, no].map((one) => one.mock.calls.length)).toEqual([0, 1]);
    view.done();
  });

  it("Given who may not answer, then only the words stand there", () => {
    const view = mount(<AskCard title={title} />);

    expect(view.host.textContent).toBe(title);
    expect(view.host.querySelectorAll('[role="button"], button')).toHaveLength(0);
    view.done();
  });
});
