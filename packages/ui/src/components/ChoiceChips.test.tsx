// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379), "Building blocks". Sizes: visual/phone-new-job.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { ChoiceChips } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const buttonNamed = (view: ReturnType<typeof mount>, name: string) => {
  const found = view.all("button").find((one) => readAloud(one).trim() === name);
  if (!found) throw new Error(`No button "${name}"`);
  return found;
};
const isBefore = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

const nothing = () => undefined;

describe("@jovi/ui ChoiceChips", () => {
  const choices = ["Lockout", "Rekey"].map((label) => ({ value: label, label }));

  it("Given `ChoiceChips` with `more`, then a More button is last, is not one of the choices, and calls `onMore`", () => {
    const onMore = vi.fn();
    const onPick = vi.fn();
    const view = mount(
      <ChoiceChips
        label="Job type"
        choices={choices}
        picked="Lockout"
        onPick={onPick}
        more={{ label: "More", onMore }}
      />,
    );

    const radios = view.all("radio");
    const more = buttonNamed(view, "More");
    press(more);

    expect(radios.map(readAloud)).toEqual(["Lockout", "Rekey"]);
    expect(isBefore(radios.at(-1) as HTMLElement, more)).toBe(true);
    expect(onMore).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    view.done();
  });

  it("Given no `more`, then there is no More button", () => {
    const view = mount(
      <ChoiceChips label="Job type" choices={choices} picked={null} onPick={nothing} />,
    );

    expect(view.all("button")).toEqual([]);
    view.done();
  });

  it("Given `oneLine`, then every choice is still there, and an empty error shows nothing", () => {
    const view = mount(
      <ChoiceChips
        label="Latest customers"
        choices={choices}
        picked={null}
        onPick={nothing}
        oneLine
      />,
    );

    expect(view.all("radio").map(readAloud)).toEqual(["Lockout", "Rekey"]);
    expect(view.all("alert")).toEqual([]);
    view.done();
  });
});
