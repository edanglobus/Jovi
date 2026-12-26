// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Appearance page, B675).
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { PagePicture, PictureChoices } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const choices = [
  { value: "light", label: "Light", picture: <PagePicture look="light" background="clean" /> },
  { value: "dark", label: "Dark", picture: <PagePicture look="dark" background="clean" /> },
  {
    value: "device",
    label: "Same as phone",
    picture: <PagePicture look="device" background="sky" />,
  },
] as const;

describe("@jovi/ui PictureChoices", () => {
  it("Given a screen reader, then it is one group of radio choices, each says its name and the picked one is checked", () => {
    const view = mount(
      <PictureChoices label="Look" choices={choices} picked="dark" onPick={() => undefined} />,
    );

    const radios = view.all("radio");

    expect(view.one("radiogroup").getAttribute("aria-label")).toBe("Look");
    expect(radios.map(readAloud)).toEqual(["Light", "Dark", "Same as phone"]);
    expect(radios.map((one) => one.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    view.done();
  });

  it("Given a choice, when it is pressed, then its value is picked, the picked one's too", () => {
    const onPick = vi.fn();
    const view = mount(
      <PictureChoices label="Look" choices={choices} picked="light" onPick={onPick} />,
    );

    for (const radio of view.all("radio")) press(radio);

    expect(onPick.mock.calls).toEqual([["light"], ["dark"], ["device"]]);
    view.done();
  });
});
