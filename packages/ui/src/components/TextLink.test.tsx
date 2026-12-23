// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4.
import { describe, expect, it, vi } from "vitest";
import { mount, press, textElement } from "../../testing/phone";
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

  // B480, spec 2026-12-23-1434-phone-team-invites.
  it('Given tone="danger", then the words are red; given a `TextLink` without it, then it looks as before', () => {
    const view = mount(<TextLink>{FORGOT}</TextLink>);
    const wordsClass = () => textElement(view.host, FORGOT).getAttribute("data-class");
    const without = wordsClass();

    view.show(<TextLink tone="danger">{FORGOT}</TextLink>);
    const danger = wordsClass();

    expect(without).toBe("font-sans text-label font-[500] text-text-link opacity-100");
    expect(danger).toContain("text-status-danger");
    expect(danger).not.toContain("text-text-link");
    view.done();
  });
});
