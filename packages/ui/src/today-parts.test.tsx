// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Colors and parts; Today): the parts of the new look.
import type * as ReactNative from "react-native";
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../testing/phone";
import { restAfter, restsOpen } from "./components/SwipeRow";
import { LOGO_LINE } from "./icons/logo-line";
import {
  ActionTiles,
  DayCard,
  DayNumbers,
  JobRow,
  LogoLine,
  StepGroup,
  StepLine,
  StepTiles,
  SwipeHint,
} from "./index";

vi.mock("./haptic", () => ({ haptic: vi.fn() }));
const size = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock("react-native", async (load) => ({
  ...(await load<typeof ReactNative>()),
  useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: size.fontScale }),
}));

const buttons = (view: ReturnType<typeof mount>) => view.all("button");

describe("LogoLine", () => {
  const lines = (done: number, all: number) => {
    const view = mount(<LogoLine done={done} all={all} size={46} />);
    const drawn = [...view.host.querySelectorAll("path")].at(1);
    const offset = drawn ? Number(drawn.getAttribute("stroke-dashoffset")) : null;
    const dot = view.host.querySelector("circle")?.getAttribute("fill");
    view.done();
    return { offset, dot };
  };

  it("Given the day's jobs, when 0, some or all are done, then the line is empty, part drawn or whole, and its dot is white only at the end", () => {
    const none = lines(0, 8);
    const some = lines(4, 8);
    const all = lines(8, 8);

    expect(none.offset).toBeNull();
    expect(some.offset).toBeCloseTo(LOGO_LINE.length / 2);
    expect(all.offset).toBe(0);
    expect(some.dot).toBe(none.dot);
    expect(all.dot).not.toBe(some.dot);
  });
});

describe("DayCard", () => {
  it("Given 3 of 8 jobs done and a job with no tech, then a screen reader hears the progress, the words and what the button is for", () => {
    const onPress = vi.fn();
    const view = mount(
      <DayCard
        progress={{ label: "3 of 8 jobs done", done: 3, all: 8 }}
        title="2 jobs need a tech"
        line="The first is at 2:15 PM"
        action={{ label: "Assign", spoken: "Assign Nina Patel", onPress }}
      />,
    );

    press(view.one("button"));

    expect(view.one("img").getAttribute("aria-label")).toBe("3 of 8 jobs done");
    expect(readAloud(view.host)).toBe(
      "3 of 8 jobs done 2 jobs need a tech The first is at 2:15 PM Assign Nina Patel",
    );
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });
});

describe("StepTiles", () => {
  it("Given a tile is on, then only it is announced as pressed, and a press gives its id", () => {
    const onPress = vi.fn();
    const tile = { icon: "check", color: "done" } as const;
    const view = mount(
      <StepTiles
        label="Show only"
        onPress={onPress}
        tiles={[
          { ...tile, id: "needs", label: "Needs a tech", count: 2, spoken: "Needs a tech, 2 jobs" },
          { ...tile, id: "done", label: "Done", count: 3, spoken: "Done, 3 jobs", on: true },
        ]}
      />,
    );

    press(buttons(view)[0] as HTMLElement);

    expect(buttons(view).map((one) => one.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(buttons(view).map(readAloud)).toEqual(["Needs a tech, 2 jobs", "Done, 3 jobs"]);
    expect(onPress.mock.calls).toEqual([["needs"]]);
    view.done();
  });
});

describe("DayNumbers and ActionTiles", () => {
  it("Given three numbers, then each is read as its name and value", () => {
    const items = [
      { label: "Booked", value: "$1,575" },
      { label: "Left for you", value: "$977", isTheirs: true },
    ];

    const view = mount(<DayNumbers items={items} />);

    expect(readAloud(view.host)).toBe("Booked $1,575 Left for you $977");
    view.done();
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
  it("Given the same money with tax, when it is pressed, then it shows that and says so; a second press goes back", () => {
    const other = {
      label: "Left, with tax",
      value: "$1,054",
      see: "See it with tax",
      back: "See it without tax",
    };
    const items = [
      { label: "Booked", value: "$1,575" },
      { label: "Left for you", value: "$977", isTheirs: true, other },
    ];
    const view = mount(<DayNumbers items={items} />);
    const said = () => view.one("button").getAttribute("aria-label");
    const before = said();
    press(view.one("button"));
    const withTax = [view.host.textContent, said()];
    press(view.one("button"));

    expect(before).toBe("Left for you, $977. See it with tax");
    expect(withTax[0]).toContain("Left, with tax$1,054");
    expect(withTax[1]).toBe("Left, with tax, $1,054. See it without tax");
    expect(said()).toBe(before);
    expect(buttons(view)).toHaveLength(1);
    view.done();
  });

  it("Given no actions, then nothing is drawn; given one, then a press runs it", () => {
    const onPress = vi.fn();
    const none = mount(<ActionTiles actions={[]} />);
    const one = mount(<ActionTiles actions={[{ label: "Call", icon: "phone", onPress }]} />);

    press(one.one("button"));

    expect(none.host.innerHTML).toBe("");
    expect(onPress).toHaveBeenCalledTimes(1);
    none.done();
    one.done();
  });
});

// Spec: agent-os/specs/2027-01-02-1030-built-like-the-pictures (B1041)
it("Given a tile that is off, then a press does nothing, and it is read in full", () => {
  const onPress = vi.fn();
  const tile = { label: "Time", spoken: "Move them to another time", icon: "clock" } as const;
  const view = mount(<ActionTiles actions={[{ ...tile, disabled: true, onPress }]} />);
  const button = view.one("button");
  press(button);

  expect(button.getAttribute("aria-label")).toBe("Move them to another time");
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(onPress).not.toHaveBeenCalled();
  view.done();
});

describe("StepGroup and JobRow", () => {
  it("Given rows and more of them, then the title is a heading and Show more is a button after the rows", () => {
    const onPress = vi.fn();
    const view = mount(
      <StepGroup title="Done" color="done" more={{ label: "Show 4 more", onPress }}>
        <JobRow title="Tom Reed" line="Car lockout, Elm St" end={{ top: "$95", under: "Mike" }} />
      </StepGroup>,
    );

    press(view.one("button"));

    expect(view.one("heading").textContent).toBe("Done");
    expect(readAloud(view.host)).toBe("Done Tom Reed Car lockout, Elm St $95 Mike Show 4 more");
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a row that opens and has a button, then they are two buttons side by side, each with its own words", () => {
    const open = vi.fn();
    const assign = vi.fn();
    const view = mount(
      <JobRow
        title="Nina Patel"
        line="2:15 PM, lockout"
        action={{ label: "Assign", spoken: "Assign Nina Patel", onPress: assign }}
        onPress={open}
      />,
    );
    const [row, button] = buttons(view) as [HTMLElement, HTMLElement];

    press(button);

    expect(row.contains(button)).toBe(false);
    expect([row, button].map(readAloud)).toEqual([
      "Nina Patel, 2:15 PM, lockout",
      "Assign Nina Patel",
    ]);
    expect([open.mock.calls.length, assign.mock.calls.length]).toEqual([0, 1]);
    view.done();
  });

  it("Given a row with swipe buttons, then they are silent and can't be pressed while the row is closed", () => {
    const call = vi.fn();
    const view = mount(
      <JobRow
        title="Grace Kim"
        onPress={vi.fn()}
        swipe={[{ id: "call", label: "Call customer", icon: "phone", onPress: call }]}
      />,
    );
    const behind = buttons(view).find((one) => one.textContent === "Call customer") as HTMLElement;

    press(behind);

    expect(call).not.toHaveBeenCalled();
    expect(readAloud(view.host)).toBe("Grace Kim");
    view.done();
  });

  it.each([
    { moved: 40, speed: 0, open: false },
    { moved: 130, speed: 0, open: true },
    { moved: 20, speed: 1, open: true },
    { moved: 200, speed: -1, open: false },
  ])("Given the row moved $moved of 228 at speed $speed, then it rests open: $open", (one) => {
    expect(restsOpen(one.moved, one.speed, 228)).toBe(one.open);
  });

  it.each([
    { moved: 130, speed: 0, rest: "actions" },
    { moved: 300, speed: 2, rest: "actions" },
    { moved: -50, speed: 0, rest: "forward" },
    { moved: -150, speed: -2, rest: "forward" },
    { moved: -230, speed: 0, rest: "run" },
    { moved: -230, speed: 1, rest: "closed" },
    { moved: -20, speed: 0, rest: "closed" },
    { moved: 0, speed: 2, rest: "closed" },
  ])(
    "Given the row moved $moved of 390 at speed $speed (below zero is to the right), then: $rest",
    (one) => {
      expect(restAfter(one, { actions: 228, row: 390 })).toBe(one.rest);
    },
  );

  it("Given a row with a next step, then it is silent behind the row, and a sign is read with the name", () => {
    const go = vi.fn();
    const view = mount(
      <JobRow
        title="Grace Kim"
        mark="You"
        onPress={vi.fn()}
        forward={{
          id: "go",
          label: "On my way",
          icon: "directions",
          color: "onTheWay",
          onPress: go,
        }}
      />,
    );
    press(buttons(view).find((one) => one.textContent === "On my way") as HTMLElement);

    expect(go).not.toHaveBeenCalled();
    expect(readAloud(view.host)).toBe("Grace Kim, You");
    view.done();
  });

  it("Given the hint, then it says it in one line, with Got it", () => {
    const done = vi.fn();
    const view = mount(
      <SwipeHint
        words="Swipe a job to call or change it"
        done={{ label: "Got it", onPress: done }}
      />,
    );
    press(buttons(view)[0] as HTMLElement);

    expect(view.host.textContent).toContain("Swipe a job to call or change it");
    expect(done).toHaveBeenCalledTimes(1);
    view.done();
  });
});

describe("StepLine", () => {
  const steps = [
    { label: "Accepted", color: "accepted", time: "10:52 AM" },
    { label: "On the way", color: "onTheWay", time: "11:08 AM" },
    { label: "Arrived", color: "arrived", time: "old" },
    { label: "Done", color: "done" },
  ] as const;

  it("Given two steps passed, then they show their time and the ones to come show none, with one sentence for a screen reader", () => {
    const words = "On the way since 11:08 AM. Next: Arrived";

    const view = mount(<StepLine label={words} steps={steps} passed={2} />);

    expect(view.host.textContent).toContain("Accepted10:52 AMOn the way11:08 AM");
    expect(view.host.textContent).not.toContain("old");
    expect(readAloud(view.host)).toBe(words);
    view.done();
  });

  it("Given large text, then every step is still there with its time", () => {
    size.fontScale = 2;

    const view = mount(<StepLine label="Steps" steps={steps} passed={1} />);

    expect(view.host.textContent).toContain("Accepted10:52 AM");
    expect(view.host.textContent).toContain("Done");
    view.done();
    size.fontScale = 1;
  });
});
