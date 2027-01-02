// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { keepPhoneProps, mount, press, readAloud } from "../../testing/phone";
import { Button, ListRow } from "../index";

/** The person's text size; react-native-web always says 1. */
const text = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock("react-native", async (original) => ({
  ...keepPhoneProps(await original<object>()),
  useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, ...text }),
}));
vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const CHEVRON = ".lucide-chevron-right";

// Text comes from a value, as with `t()`: lint refuses raw text outside a <Text>.
const ASSIGN = "Assign";

describe("@jovi/ui ListRow", () => {
  it("Given a ListRow with onPress and no end, then the whole row is one button named by its title and line, it shows a chevron, and a press runs onPress once", () => {
    const onPress = vi.fn();
    const view = mount(<ListRow title="Dani" line="Free until 1:30 PM" onPress={onPress} />);
    const row = view.one("button");

    press(row);

    expect(row.textContent).toBe(view.host.textContent);
    expect(readAloud(row)).toMatch(/^Dani\b.*\bFree until 1:30 PM$/);
    expect(row.querySelector(CHEVRON)).not.toBeNull();
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a ListRow with onPress and a Button as end, then they are two buttons, neither inside the other, and pressing one does not run the other", () => {
    const open = vi.fn();
    const assign = vi.fn();
    const view = mount(
      <ListRow
        title="Kevin Brooks"
        onPress={open}
        end={
          <Button size="sm" onPress={assign}>
            {ASSIGN}
          </Button>
        }
      />,
    );
    const buttons = view.all("button");
    const [row, end] = buttons as [HTMLElement, HTMLElement];

    expect(buttons.map(readAloud)).toEqual(["Kevin Brooks", "Assign"]);
    expect(row.contains(end) || end.contains(row)).toBe(false);
    expect(view.host.querySelector(CHEVRON)).toBeNull();

    press(row);
    expect([open.mock.calls.length, assign.mock.calls.length]).toEqual([1, 0]);
    press(end);
    expect([open.mock.calls.length, assign.mock.calls.length]).toEqual([1, 1]);
    view.done();
  });

  // Spec 2027-01-02-1030-built-like-the-pictures (B1041): a long name ends with three dots.
  it("Given a row about a person, then the name stays on one line; given large text, it goes on under itself", () => {
    const name = "Bartholomew Montgomery-Featherstonehaugh";
    const linesOf = (title: string) => {
      const view = mount(<ListRow avatar={name} title={title} />);
      const words = [...view.host.querySelectorAll("*")].filter((at) => at.textContent === title);
      const isOne = words.some((at) => getComputedStyle(at).textOverflow === "ellipsis");
      view.done();
      return isOne ? "one line" : "all";
    };

    expect(linesOf(name)).toBe("one line");
    // A title that says an amount is never cut.
    expect(linesOf(`${name} owes $406.23`)).toBe("all");
    text.fontScale = 2;
    expect(linesOf(name)).toBe("all");
    text.fontScale = 1;
  });

  // B476, spec 2026-12-24-0400-phone-business-settings.
  it("Given a value, then it stands before the chevron, and the row is read with it", () => {
    const view = mount(<ListRow title="Address" value="Not set" onPress={() => undefined} />);
    const row = view.one("button");

    expect(readAloud(row)).toBe("Address, Not set");
    expect(row.textContent).toBe("AddressNot set");
    expect(row.querySelector(CHEVRON)).not.toBeNull();
    view.done();
  });

  it("Given large text, an empty amount and a value, then the words keep their room before the value", () => {
    text.fontScale = 2;
    const view = mount(<ListRow title="Address" amount="" value="Not set" />);
    text.fontScale = 1;

    const words = view.host.querySelector<HTMLElement>('[data-class*="basis-"]');

    expect(words?.style.flexBasis).not.toBe("");
    view.done();
  });

  // B480, spec 2026-12-23-1434-phone-team-invites ("every way is off").
  it("Given a disabled ListRow, then a press does nothing and a screen reader hears that it is off", () => {
    const onPress = vi.fn();
    const view = mount(<ListRow title="Send as a text" disabled onPress={onPress} />);
    const row = view.one("button");

    press(row);

    expect(row.getAttribute("aria-disabled")).toBe("true");
    expect(onPress).not.toHaveBeenCalled();
    view.done();
  });

  // Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381). No layout here, so it reads the class.
  it("Given an avatar and a Button as end, then the words keep more room before the button moves under them", () => {
    const end = <Button size="sm">{ASSIGN}</Button>;
    const view = mount(<ListRow title="Dani" avatar="Dani" end={end} />);
    const plain = mount(<ListRow title="Dani" end={end} />);
    const words = (one: typeof view) => one.host.querySelector('[data-class*="basis-"]');

    expect(words(view)?.getAttribute("data-class")).toContain("basis-52");
    expect(words(plain)?.getAttribute("data-class")).toContain("basis-40");
    view.done();
    plain.done();
  });

  it.each([1.1, 2])(
    "Given large text (%s), then the words get that much more room, never less than at normal size",
    (fontScale) => {
      text.fontScale = fontScale;
      const end = <Button size="sm">{ASSIGN}</Button>;
      const view = mount(<ListRow title="Dani" avatar="Dani" end={end} />);
      const plain = mount(<ListRow title="Dani" end={end} />);
      text.fontScale = 1;
      const basis = (one: typeof view) =>
        Number.parseFloat(
          one.host.querySelector<HTMLElement>('[data-class*="basis-"]')?.style.flexBasis ?? "",
        );

      expect(basis(view)).toBeCloseTo(208 * fontScale);
      expect(basis(plain)).toBeCloseTo(160 * fontScale);
      view.done();
      plain.done();
    },
  );

  it("Given a ListRow without onPress, then it is not a button and has no chevron", () => {
    const view = mount(<ListRow title="Kevin Brooks" line="3:00 PM" />);

    const buttons = view.host.querySelectorAll('[role="button"], button, [tabindex="0"]');

    expect(view.host.textContent).toBe("Kevin Brooks3:00 PM");
    expect(buttons).toHaveLength(0);
    expect(view.host.querySelector(CHEVRON)).toBeNull();
    view.done();
  });

  it("Given `checked`, then the row is a checkbox that says if it is on, has no chevron, and a press runs onPress", () => {
    const onPress = vi.fn();
    const view = mount(<ListRow title="Mike" line="Free" checked onPress={onPress} />);

    press(view.one("checkbox"));

    expect(view.one("checkbox").getAttribute("aria-checked")).toBe("true");
    expect(readAloud(view.one("checkbox"))).toBe("Mike, Free");
    expect(view.host.querySelector(CHEVRON)).toBeNull();
    expect(onPress).toHaveBeenCalledTimes(1);
    view.show(<ListRow title="Mike" line="Free" checked={false} onPress={onPress} />);
    expect(view.one("checkbox").getAttribute("aria-checked")).toBe("false");
    view.done();
  });

  it("Given avatar, then the name is read once", () => {
    const view = mount(<ListRow avatar="Dana Rosen" title="Dana Rosen" line="On the way" />);

    const read = readAloud(view.host);

    expect(view.host.textContent).toContain("DR");
    expect(read.match(/Dana Rosen/g)).toHaveLength(1);
    expect(read).not.toMatch(/\bDR\b/);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), One tech.
  it("Given `picked`, then the row is a radio that says its name and line, with no chevron, and calls onPress", () => {
    const pick = vi.fn();
    const view = mount(
      <>
        <ListRow avatar="Mike Tan" title="Mike Tan" line="Free" picked onPress={pick} />
        <ListRow avatar="Bo Lind" title="Bo Lind" picked={false} onPress={pick} />
      </>,
    );

    const radios = view.all("radio");
    press(radios[1] as HTMLElement);

    expect(radios.map(readAloud)).toEqual(["Mike Tan, Free", "Bo Lind"]);
    expect(radios.map((one) => one.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    expect(view.host.querySelector(CHEVRON)).toBeNull();
    expect(pick).toHaveBeenCalledTimes(1);
    view.done();
  });
});
