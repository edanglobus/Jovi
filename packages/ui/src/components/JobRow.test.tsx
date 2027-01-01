// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner): a row's swipe buttons are also a
// screen reader's actions. The web has no such actions, so the fake says which element was given them.
import type { ComponentProps, ComponentType } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { JobRow } from "../index";

type Spoken = {
  role?: string;
  accessible?: boolean;
  accessibilityActions?: { name: string; label: string }[];
  onAccessibilityAction?: (event: { nativeEvent: { actionName: string } }) => void;
};
const stops = vi.hoisted(() => ({ all: [] as Spoken[] }));

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) => {
  const real = await load<Record<string, ComponentType<Spoken>>>();
  const watched = (name: string) => {
    const Real = real[name] as ComponentType<Spoken>;
    return function Watched(props: Spoken) {
      if (props.accessibilityActions) stops.all.push(props);
      return <Real {...props} />;
    };
  };
  return { ...real, View: watched("View"), Pressable: watched("Pressable") };
});

beforeEach(() => {
  stops.all.length = 0;
});

const none = () => undefined;
const assign = { label: "Assign", spoken: "Assign Grace Kim", onPress: none };
const rows: [string, Partial<ComponentProps<typeof JobRow>>][] = [
  ["only words", {}],
  ["that opens", { onPress: none }],
  ["with a button", { action: assign }],
  ["that opens and has a button", { action: assign, onPress: none }],
];

describe("JobRow's actions for a screen reader", () => {
  it.each(rows)(
    "Given a row %s with swipe buttons, then one stop has the same buttons as actions, and each runs its own",
    (_name, row) => {
      const call = vi.fn();
      const change = vi.fn();
      const view = mount(
        <JobRow
          {...row}
          title="Grace Kim"
          swipe={[
            { id: "call", label: "Call customer", icon: "phone", onPress: call },
            { id: "tech", label: "Change tech", icon: "user", onPress: change },
          ]}
        />,
      );
      const [stop, ...others] = stops.all;

      stop?.onAccessibilityAction?.({ nativeEvent: { actionName: "tech" } });

      expect(others).toEqual([]);
      expect(stop?.role === "button" || stop?.accessible).toBe(true);
      expect(stop?.accessibilityActions?.map(({ label }) => label)).toEqual([
        "Call customer",
        "Change tech",
      ]);
      expect([call.mock.calls.length, change.mock.calls.length]).toEqual([0, 1]);
      view.done();
    },
  );

  it("Given a next step on a swipe, then it is the first action; with a button of its own it is said once", () => {
    const forward = {
      id: "go",
      label: "On my way",
      icon: "directions",
      color: "onTheWay",
      onPress: vi.fn(),
    } as const;
    const names = () => stops.all.at(-1)?.accessibilityActions?.map(({ label }) => label);
    const swipe = [{ id: "call", label: "Call customer", icon: "phone", onPress: none }] as const;
    const one = mount(<JobRow title="Grace Kim" onPress={none} {...{ forward, swipe }} />);
    expect(names()).toEqual(["On my way", "Call customer"]);
    one.done();
    const two = mount(
      <JobRow title="Grace Kim" onPress={none} action={assign} {...{ forward, swipe }} />,
    );
    expect(names()).toEqual(["Call customer"]);
    two.done();
  });

  it("Given a row with no swipe buttons, then it has no actions", () => {
    const view = mount(<JobRow title="Grace Kim" onPress={none} />);

    expect(stops.all).toEqual([]);
    view.done();
  });

  it("Given a person and money beside the button, then the row says the money and the picture is quiet", () => {
    const view = mount(
      <JobRow
        title="Mike"
        avatar="Mike Reyes"
        line="7 jobs"
        amount="$834.75"
        action={assign}
        onPress={none}
      />,
    );
    const { host } = view;

    expect(host.querySelector('[aria-label="Mike, 7 jobs, $834.75"]')).not.toBeNull();
    const quiet = [...host.querySelectorAll('[aria-hidden="true"]')].map((one) => one.textContent);
    expect(new Set(quiet)).toEqual(new Set(["MR", "$834.75"]));
    view.done();
  });
});

describe("A row to choose (B943)", () => {
  it("Given it is chosen, then the whole row is one ticked box that says the job once", () => {
    const onPress = vi.fn();
    const page = mount(
      <JobRow title="Grace Kim" line="Rekey" end={{ top: "2:15 PM" }} checked onPress={onPress} />,
    );
    const box = page.one("checkbox");
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(box.getAttribute("aria-label")).toBe("Grace Kim, Rekey, 2:15 PM");
    box.click();
    expect(onPress).toHaveBeenCalledOnce();
    page.done();
  });
});
