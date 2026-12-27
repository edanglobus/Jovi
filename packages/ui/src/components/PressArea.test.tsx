// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-26-2000-app-speed-part-2, "A press can be seen".
import { Text } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { hold, mount, press } from "../../testing/phone";
import { Checkbox, DateStepper, PictureChoices, PressArea, Segmented, TabPage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const opacity = (element: HTMLElement) => getComputedStyle(element).opacity || "1";

async function expectDims(element: HTMLElement) {
  expect(opacity(element)).toBe("1");
  const lift = await hold(element);
  expect(opacity(element)).toBe("0.6");
  await lift();
  expect(opacity(element)).toBe("1");
}

describe("@jovi/ui PressArea", () => {
  it("Given a finger on a press area, then it dims until the finger lifts, and a tap still runs onPress once", async () => {
    const onPress = vi.fn();
    const view = mount(
      <PressArea role="button" onPress={onPress}>
        <Text>Open job</Text>
      </PressArea>,
    );

    await expectDims(view.one("button"));
    onPress.mockClear();
    press(view.one("button"));

    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a press area that is off, when a finger is on it, then it does not dim", async () => {
    const view = mount(<PressArea role="button" disabled />);

    const lift = await hold(view.one("button"));

    expect(opacity(view.one("button"))).toBe("1");
    await lift();
    view.done();
  });

  const none = () => undefined;
  it.each([
    [
      "DateStepper arrow",
      <DateStepper
        key="d"
        title="December"
        back={{ label: "Month before", onPress: none }}
        forward={{ label: "Next month" }}
      />,
      "button",
    ],
    ["Checkbox", <Checkbox key="c" label="No tax" />, "checkbox"],
    [
      "Segmented",
      <Segmented key="s" label="Paid" options={[{ value: "a", label: "A" }]} />,
      "radio",
    ],
    [
      "PictureChoices",
      <PictureChoices
        key="p"
        label="Look"
        choices={[{ value: "a", label: "A", picture: <Text>a</Text> }]}
        picked="b"
        onPick={none}
      />,
      "radio",
    ],
    [
      "TabPage back",
      <TabPage key="t" title="Team" back={{ label: "Settings", onPress: none }} topInset={0}>
        <Text>page</Text>
      </TabPage>,
      "button",
    ],
  ] as const)(
    "Given a finger on %s, then it dims until the finger lifts",
    async (_, node, role) => {
      const view = mount(node);

      await expectDims(view.all(role)[0] as HTMLElement);
      view.done();
    },
  );
});
