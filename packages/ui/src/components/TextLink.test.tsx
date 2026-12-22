// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4.
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { TextLink } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const FORGOT = "Forgot password?";
const CREATE = "Create an account";

describe("@jovi/ui TextLink", () => {
  it("Given TextLink, then it is a button, and a link when it goes somewhere, and a press calls onPress", () => {
    const onPress = vi.fn();
    const view = mount(<TextLink onPress={onPress}>{FORGOT}</TextLink>);
    press(view.one("button"));
    expect(onPress).toHaveBeenCalledTimes(1);

    view.show(
      <TextLink role="link" onPress={onPress}>
        {CREATE}
      </TextLink>,
    );
    expect(view.one("link").textContent).toBe(CREATE);
    view.done();
  });
});
