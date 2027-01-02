// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948): the pills, the sheet and the page of a
// form on a page of the Servlex look. How they work before it: their own tests.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../testing/phone";
import { gridSizes } from "./day-grid-sizes";
import {
  BottomSheet,
  ChoiceChips,
  DayGrid,
  DetailPage,
  FilterChips,
  IconButton,
  JobRow,
  ListRow,
  MoneyLines,
  NewGroups,
  SheetPage,
} from "./index";

vi.mock("./haptic", () => ({ haptic: vi.fn() }));

const INSETS = { top: 0, bottom: 0 };

describe("parts on a page of the Servlex look", () => {
  it("Given what was typed, then that part of a row stands out, in the title, else in the line, and the row is read as before", () => {
    const blueOf = (
      title: string,
      line: string,
      typed: string,
      Row: typeof ListRow | typeof JobRow = ListRow,
    ) => {
      const view = mount(<Row title={title} line={line} typed={typed} onPress={vi.fn()} />);
      // Words in words: only the typed part is an element inside its text.
      const blue = [...view.one("button").querySelectorAll("*")].filter(
        (one) => one.childElementCount === 0 && one.parentElement?.textContent !== one.textContent,
      );
      const words = blue
        .map((one) => one.textContent)
        .filter((one) => one !== line && one !== title);
      const found = { blue: words, said: readAloud(view.one("button")) };
      view.done();
      return found;
    };

    expect(blueOf("Holly Green", "202-555-0342", "gr")).toEqual({
      blue: ["Gr"],
      said: "Holly Green, 202-555-0342",
    });
    expect(blueOf("Holly Green", "202-555-0342", "2025550").blue).toEqual(["202-555-0"]);
    expect(blueOf("Holly Green", "Rekey, 12 Warner Ave", "gr", JobRow).blue).toEqual(["Gr"]);
    expect(blueOf("Holly Green", "Rekey, 12 Warner Ave", "12 w", JobRow).blue).toEqual(["12 W"]);
    expect(blueOf("Holly Green", "202-555-0342", "zz").blue).toEqual([]);
  });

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

  it("Given choices on a white card, then a chip doesn't have the card's own color", () => {
    const fill = (onCard: boolean) => {
      const view = mount(
        <NewGroups>
          <ChoiceChips
            label="Source"
            choices={[{ value: "google", label: "Google" }]}
            picked={null}
            onPick={vi.fn()}
            onCard={onCard}
          />
        </NewGroups>,
      );
      const color = (view.one("radio").firstElementChild as HTMLElement).style.backgroundColor;
      view.done();
      return color;
    };
    expect(fill(true)).not.toBe("");
    expect(fill(true)).not.toBe(fill(false));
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

  it("Given a day as hours, then each job and name is there, a job is a button, and the now line only when it is today", () => {
    const onPress = vi.fn();
    const job = {
      ...{
        id: "1",
        title: "Lucy",
        line: "Rekey",
        label: "11:30 AM, Lucy Hale, Rekey, Arrived, Mike",
      },
      ...{ color: "arrived" as const, isOver: false, start: 210, minutes: 60, lane: 0, of: 1 },
    };
    const columns = [
      { id: "none", name: "No tech", color: "needsTech" as const, jobs: [] },
      {
        id: "mike",
        name: "Mike",
        under: "Off",
        jobs: [
          { ...job, onPress },
          { ...job, id: "2", isOver: true },
        ],
      },
    ];
    const view = mount(
      <DayGrid
        label="Technician"
        hours={["8 AM", "9 AM"]}
        end="10 AM"
        opensAt={0}
        now={30}
        columns={columns}
      />,
    );
    expect(view.host.textContent).toContain("No techMikeOff");
    expect(view.host.textContent).toContain("8 AM9 AM10 AM");
    press(view.one("button"));
    expect(view.one("button").getAttribute("aria-label")).toBe(job.label);
    expect(onPress).toHaveBeenCalledOnce();
    const lines = () => [...view.host.querySelectorAll<HTMLElement>('[style*="top: 28px"]')];
    expect(lines().map(({ style }) => style.top)).toEqual(["28px", "28px"]);
    // A job ahead is solid, a done one an eighth of its color.
    const fills = [...view.host.querySelectorAll<HTMLElement>("[style*=background-color]")];
    const teal = fills.filter(
      ({ style }) => style.backgroundColor === fills.at(-2)?.style.backgroundColor,
    );
    expect(teal).toHaveLength(1);
    view.show(
      <DayGrid
        label="Technician"
        hours={["8 AM"]}
        end="9 AM"
        opensAt={0}
        now={null}
        columns={columns}
      />,
    );
    expect(lines()).toEqual([]);
    view.done();
  });

  it("Given many techs or very large text, then columns keep their least width, and one always fits beside the hours", () => {
    const phone = { width: 390, height: 844, fontScale: 1 };
    expect(gridSizes(phone, 4)).toMatchObject({ times: 58, lane: 79.25 });
    expect(gridSizes(phone, 9)).toMatchObject({ times: 58, lane: 76 });
    expect(gridSizes({ ...phone, fontScale: 3.1 }, 4)).toMatchObject({ times: 116, lane: 235.6 });
  });

  it("Given a DetailPage, then its one heading is the large title with its line, and the way back is a button", () => {
    const onBack = vi.fn();
    const view = mount(
      <NewGroups>
        <DetailPage title="Look" line="Only you" backLabel="Me" onBack={onBack} insets={INSETS}>
          <ListRow title="Dark" />
        </DetailPage>
      </NewGroups>,
    );

    expect(view.one("heading").textContent).toBe("Look");
    expect(view.host.textContent).toBe("MeLookOnly youDark");
    press(view.one("button"));
    expect(onBack).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a row of news, then a new one is read as Unread first, and none has a chevron", () => {
    const show = (isNew: boolean) =>
      mount(
        <ListRow
          title="Dana closed a job"
          icon="check"
          iconColor="done"
          news={{ isNew, word: "Unread" }}
          onPress={vi.fn()}
        />,
      );
    const fresh = show(true);
    const read = show(false);

    expect(readAloud(fresh.one("button"))).toBe("Unread, Dana closed a job");
    expect(readAloud(read.one("button"))).toBe("Dana closed a job");
    expect(fresh.host.querySelector(".lucide-chevron-right")).toBeNull();
    fresh.done();
    read.done();
  });
});
