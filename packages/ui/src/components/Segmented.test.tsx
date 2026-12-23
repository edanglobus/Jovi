// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, press, readAloud, textElement } from "../../testing/phone";
import { haptic } from "../haptic";
import { Segmented } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const options = [
  { value: "now", label: "Now" },
  { value: "later", label: "Later today" },
  { value: "day", label: "Pick a day" },
] as const;

type View = ReturnType<typeof mount>;
const radio = (view: View, index: number) => view.all("radio")[index] as HTMLElement;
const picked = (view: View) =>
  view
    .all("radio")
    .filter((item) => item.getAttribute("aria-checked") === "true")
    .map(readAloud);

beforeEach(() => vi.mocked(haptic).mockClear());

describe("@jovi/ui Segmented", () => {
  it("Given options, then they are a named radio group, one radio each, with the picked one checked", () => {
    const view = mount(<Segmented label="When" options={options} value="later" />);

    const radios = [...view.one("radiogroup").querySelectorAll('[role="radio"]')];

    expect(view.one("radiogroup").getAttribute("aria-label")).toBe("When");
    expect(radios.map(readAloud)).toEqual(["Now", "Later today", "Pick a day"]);
    expect(radios.map((item) => item.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    view.done();
  });

  it("Given a press on another option, then onValueChange gets its value once and one tick haptic plays; given a press on the picked one, then neither happens", () => {
    const onValueChange = vi.fn();
    const view = mount(
      <Segmented label="When" options={options} defaultValue="now" onValueChange={onValueChange} />,
    );

    press(radio(view, 0));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(haptic).not.toHaveBeenCalled();

    press(radio(view, 2));
    expect(onValueChange.mock.calls).toEqual([["day"]]);
    expect(vi.mocked(haptic).mock.calls).toEqual([["tick"]]);
    view.done();
  });

  it("Given value from the caller, then the pick follows it; given defaultValue, then it moves by itself", () => {
    const held = mount(<Segmented label="When" options={options} value="now" />);
    press(radio(held, 1));
    expect(picked(held)).toEqual(["Now"]);
    held.show(<Segmented label="When" options={options} value="later" />);
    expect(picked(held)).toEqual(["Later today"]);
    held.done();

    const free = mount(<Segmented label="When" options={options} defaultValue="now" />);
    press(radio(free, 1));
    expect(picked(free)).toEqual(["Later today"]);
    free.done();
  });

  it("Given disabled, then no press changes the pick", () => {
    const onValueChange = vi.fn();
    const view = mount(
      <Segmented
        label="When"
        options={options}
        defaultValue="now"
        onValueChange={onValueChange}
        disabled
      />,
    );

    for (const item of view.all("radio")) press(item);

    expect(picked(view)).toEqual(["Now"]);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(haptic).not.toHaveBeenCalled();
    view.done();
  });

  // B480, spec 2026-12-23-1434-phone-team-invites.
  it("Given a form field, then its label shows for the eye and is said once; given a `Segmented` without it, then it looks as before", () => {
    const view = mount(<Segmented label="Send it by" options={options} value="now" />);
    const without = view.host.textContent;

    view.show(<Segmented field label="Send it by" options={options} value="now" />);
    const label = textElement(view.host, "Send it by");

    expect(without).toBe("NowLater todayPick a day");
    expect(label.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(view.one("radiogroup").getAttribute("aria-label")).toBe("Send it by");
    expect(view.all("radio")).toHaveLength(3);
    view.done();
  });
});
