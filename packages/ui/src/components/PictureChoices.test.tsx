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

  // Spec: agent-os/specs/2027-01-02-0745-background-groups (B1022)
  it("Given two parts, then each has its title, in one group of radio choices, and a press in the other part is picked", () => {
    const onPick = vi.fn();
    const groups = [
      { title: "Regular", choices: choices.slice(0, 2) },
      { title: "Special", choices: choices.slice(2) },
    ];
    const view = mount(
      <PictureChoices label="Look" groups={groups} picked="dark" onPick={onPick} />,
    );

    press(view.all("radio")[2] as HTMLElement);

    expect(view.all("radiogroup")).toHaveLength(1);
    expect(view.all("heading").map(readAloud)).toEqual(["Regular", "Special"]);
    expect(onPick.mock.calls).toEqual([["device"]]);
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
