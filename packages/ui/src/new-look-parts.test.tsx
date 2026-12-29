// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948): the pills, the sheet and the page of a
// form on a page of the Servlex look. How they work before it: their own tests.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../testing/phone";
import { BottomSheet, ChoiceChips, FilterChips, JobRow, NewGroups, SheetPage } from "./index";

vi.mock("./haptic", () => ({ haptic: vi.fn() }));

const INSETS = { top: 0, bottom: 0 };

describe("parts on a page of the Servlex look", () => {
  it("Given filters, then each is a button that says if it is on, and a press gives its id", () => {
    const onPress = vi.fn();
    const chips = [
      { id: "all", label: "All", on: false },
      { id: "unpaid", label: "Not paid", on: true, color: "late" as const },
    ];
    const view = mount(
      <NewGroups>
        <FilterChips label="Show" chips={chips} onPress={onPress} />
      </NewGroups>,
    );

    const buttons = view.all("button");
    expect(buttons.map((one) => one.getAttribute("aria-selected"))).toEqual(["false", "true"]);
    press(buttons[0] as HTMLElement);
    expect(onPress).toHaveBeenCalledWith("all");
    view.done();
  });

  it("Given a choice, then its pills are radios, and off while something is sent", () => {
    const onPick = vi.fn();
    const choices = [
      { value: "cash", label: "Cash" },
      { value: "card", label: "Card" },
    ];
    const show = (disabled: boolean) =>
      mount(
        <NewGroups>
          <ChoiceChips
            label="How they paid"
            choices={choices}
            picked="cash"
            onPick={onPick}
            disabled={disabled}
          />
        </NewGroups>,
      );

    const view = show(false);
    const radios = view.all("radio");
    expect(radios.map((one) => one.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    press(radios[1] as HTMLElement);
    expect(onPick).toHaveBeenCalledWith("card");
    view.done();

    const busy = show(true);
    press(busy.all("radio")[1] as HTMLElement);
    expect(onPick).toHaveBeenCalledTimes(1);
    busy.done();
  });

  it("Given a form page, then its way out stands over the title and still works", () => {
    const onPress = vi.fn();
    const view = mount(
      <NewGroups>
        <SheetPage title="Close the job" action={{ label: "Cancel", onPress }} bottomInset={0}>
          {null}
        </SheetPage>
      </NewGroups>,
    );

    const [cancel] = view.all("button");
    expect(readAloud(cancel as HTMLElement)).toBe("Cancel");
    press(cancel as HTMLElement);
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a sheet with an action and a footer, then both show", () => {
    const onPress = vi.fn();
    const view = mount(
      <BottomSheet
        title="Filters"
        action={{ label: "Clear", onPress }}
        close={{ label: "Close", onPress: () => undefined }}
        insets={INSETS}
        footer={<ChoiceChips label="Foot" choices={[]} picked={null} onPick={() => undefined} />}
      />,
    );

    expect(view.host.textContent).toContain("Clear");
    expect(view.host.textContent).toContain("Foot");
    view.done();
  });

  it("Given a row whose button is off (a saved list), then a press does nothing", () => {
    const onPress = vi.fn();
    const action = { label: "Mark paid", spoken: "Mark paid for Grace", onPress, disabled: true };
    const view = mount(<JobRow title="Grace Kim" line="$95" lineColor="late" action={action} />);

    press(view.all("button")[0] as HTMLElement);

    expect(onPress).not.toHaveBeenCalled();
    view.done();
  });
});
