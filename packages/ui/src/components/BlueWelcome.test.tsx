// @vitest-environment happy-dom
// B938, spec 2026-12-28-1400-servlex-look.
import { Text } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { BlueWelcome, FormPage, NewGroups, SheetPage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const insets = { top: 0, bottom: 0 };
const headings = (host: HTMLElement) =>
  [...host.querySelectorAll('h1, h2, [role="heading"]')].map((each) => each.textContent);

describe("the first pages in the Servlex look", () => {
  it("Given BlueWelcome, then the logo is read as the app's name, the title is the heading, and each way in works", () => {
    const [create, logIn] = [vi.fn(), vi.fn()];
    const view = mount(
      <BlueWelcome
        name="Servlex"
        title="Your day, sorted"
        line="Jobs, techs and money."
        actions={[
          { label: "Create account", onPress: create },
          { label: "Log in", onPress: logIn },
        ]}
        insets={insets}
      />,
    );

    expect(view.one("img").getAttribute("aria-label")).toBe("Servlex");
    expect(headings(view.host)).toEqual(["Your day, sorted"]);
    const buttons = [...view.host.querySelectorAll<HTMLElement>('button, [role="button"]')];
    for (const button of buttons) press(button);
    expect(buttons.map((each) => each.textContent)).toEqual(["Create account", "Log in"]);
    expect(create).toHaveBeenCalledOnce();
    expect(logIn).toHaveBeenCalledOnce();
    view.done();
  });

  it("Given a form in the new look, then it has no logo, one heading, and Back in words", () => {
    const onBack = vi.fn();
    const view = mount(
      <NewGroups>
        <FormPage
          logo={<Text>Logo</Text>}
          title="Welcome back"
          onBack={onBack}
          backLabel="Back"
          insets={insets}
        >
          <Text>Fields</Text>
        </FormPage>
      </NewGroups>,
    );

    expect(view.host.textContent).toBe("BackWelcome backFields");
    expect(headings(view.host)).toEqual(["Welcome back"]);
    press(view.host.querySelector<HTMLElement>('button, [role="button"]') as HTMLElement);
    expect(onBack).toHaveBeenCalledOnce();
    view.done();
  });

  it.each([
    [true, "BHJoin"],
    [false, "Join"],
  ])("Given a sheet with a mark, when the new look is %s, then it reads %s", (isOn, words) => {
    const view = mount(
      <NewGroups isOn={isOn}>
        <SheetPage mark={<Text>BH</Text>} title="Join" bottomInset={0}>
          {null}
        </SheetPage>
      </NewGroups>,
    );
    expect(view.host.textContent).toBe(words);
    view.done();
  });
});
