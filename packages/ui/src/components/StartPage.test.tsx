// @vitest-environment happy-dom
// B541, spec 2026-12-23-1555-bax-character.
import { Image } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Logo, StartPage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui StartPage", () => {
  it("Given the app opens, then the name and the line are read aloud, the picture is silent", () => {
    const view = mount(
      <StartPage
        picture={<Image source={{ uri: "data:," }} accessibilityLabel="A picture" />}
        logo={<Logo label="Servlex" mark={{ uri: "data:," }} />}
        line="Getting your day ready"
      />,
    );

    expect(readAloud(view.host)).toBe("Servlex Getting your day ready");
    view.done();
  });
});
