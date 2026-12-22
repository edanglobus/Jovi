// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4.
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { PasswordInput } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const field = (value: string, sending = false) => (
  <PasswordInput
    label="Password"
    showLabel="Show"
    hideLabel="Hide"
    value={value}
    sending={sending}
  />
);

describe("@jovi/ui PasswordInput", () => {
  it("Given PasswordInput, when Show is pressed, then the text shows and the button says Hide; pressed again, it hides", () => {
    const view = mount(field("secret"));
    const input = view.host.querySelector("input") as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(view.one("button").textContent).toBe("Show");
    expect(view.one("button").getAttribute("aria-label")).toBe("Show, Password");

    press(view.one("button"));
    expect(input.type).toBe("text");
    expect(input.value).toBe("secret");
    expect(view.one("button").textContent).toBe("Hide");

    press(view.one("button"));
    expect(input.type).toBe("password");
    view.done();
  });

  it("Given the password is shown, when its form is sent, then the field hides again and stays hidden", () => {
    const view = mount(field("secret"));
    press(view.one("button"));

    view.show(field("secret", true));
    view.show(field("secret"));

    expect(view.host.querySelector("input")?.type).toBe("password");
    view.done();
  });

  it("Given the password is shown, when it is emptied (sent and wrong), then the field hides again", () => {
    const view = mount(field("secret"));
    press(view.one("button"));

    view.show(field(""));

    expect(view.host.querySelector("input")?.type).toBe("password");
    view.done();
  });
});
