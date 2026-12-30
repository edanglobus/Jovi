// @vitest-environment happy-dom
// B937, spec 2026-12-28-1400-servlex-look.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { NewGroups, StateCard } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const card = (onPress: () => void) => (
  <StateCard
    inline
    tone="warning"
    title="No connection"
    body="Your jobs show when you're back online."
    action={{ label: "Try again", onPress }}
  />
);

describe("@jovi/ui StateCard", () => {
  it.each([true, false])(
    "Given the new look is %s, then its words are read and its action works",
    (isOn) => {
      const onPress = vi.fn();
      const view = mount(<NewGroups isOn={isOn}>{card(onPress)}</NewGroups>);

      view.host.querySelector<HTMLElement>("[role=button],button")?.click();

      expect(readAloud(view.host)).toContain("No connection");
      expect(readAloud(view.host)).toContain("back online");
      expect(onPress).toHaveBeenCalledOnce();
      view.done();
    },
  );
});
