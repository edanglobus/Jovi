// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948): the pills, the sheet and the page of a
// form on a page of the Servlex look. How they work before it: their own tests.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../testing/phone";
import {
  BottomSheet,
  ChoiceChips,
  FilterChips,
  IconButton,
  JobRow,
  MoneyLines,
  NewGroups,
  SheetPage,
} from "./index";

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

  it("Given a choice the page has already asked, then its label is not drawn and still names it", () => {
    const view = mount(
      <NewGroups>
        <ChoiceChips
          label="How did they pay?"
          hideLabel
          choices={[{ value: "cash", label: "Cash" }]}
          picked={null}
          onPick={vi.fn()}
        />
      </NewGroups>,
    );
    expect(view.host.textContent).toBe("Cash");
    expect(view.one("radiogroup").getAttribute("aria-label")).toBe("How did they pay?");
    view.done();
  });

  it("Given money lines, then each is said with its amount, in order, and the note comes last", () => {
    const view = mount(
      <NewGroups>
        <MoneyLines
          lines={[
            { key: "tax", label: "Tax", amount: "$1" },
            { key: "mine", label: "You keep", amount: "$2", look: "positive" },
            { key: "give", label: "You give", amount: "$3" },
          ]}
          note="35%: $2"
        />
      </NewGroups>,
    );
    expect(view.host.textContent).toBe("Tax$1You keep$2You give$335%: $2");
    view.done();
  });

  it("Given the round and the quiet button, then both can be pressed by their name", () => {
    const onPress = vi.fn();
    const view = mount(
      <>
        <IconButton
          look="round"
          icon="calendar"
          accessibilityLabel="Open the calendar"
          onPress={onPress}
        />
        <IconButton look="quiet" size={32} icon="x" accessibilityLabel="Close" onPress={onPress} />
      </>,
    );
    const buttons = view.all("button");
    expect(buttons.map((one) => one.getAttribute("aria-label"))).toEqual([
      "Open the calendar",
      "Close",
    ]);
    for (const one of buttons) press(one as HTMLElement);
    expect(onPress).toHaveBeenCalledTimes(2);
    view.done();
  });
});
