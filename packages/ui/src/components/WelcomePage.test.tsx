// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4.
import { Image } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Badge, Logo, WelcomePage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const BUTTON = "Log in";

describe("@jovi/ui WelcomePage", () => {
  it("Given WelcomePage, then the picture is silent, the title is a heading, and the buttons and the small print show", () => {
    const view = mount(
      <WelcomePage
        logo={<Logo label="Servlex" mark={{ uri: "data:," }} />}
        picture={{ uri: "data:,phone" }}
        beside={<Image source={{ uri: "data:,him" }} accessibilityLabel="A picture" />}
        title="Your day, sorted"
        subtitle="Jobs, techs and money in one place."
        note="By continuing, you agree."
      >
        <Badge>{BUTTON}</Badge>
      </WelcomePage>,
    );

    expect(view.host.querySelector('h1, [role="heading"]')?.textContent).toBe("Your day, sorted");
    expect(readAloud(view.host)).toBe(
      "Servlex Your day, sorted Jobs, techs and money in one place. Log in By continuing, you agree.",
    );
    view.done();
  });
});
