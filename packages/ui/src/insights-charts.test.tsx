// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462): the phone's chart parts. Text props only. Sizes in a
// real browser: visual/phone-insights.spec.ts. The web's names and props where the web has one:
// - ChartCard `title`, `topic?`, `line?`, `tint?`, `children`; StatStrip `items { label, value, line? }[]`
// - RunningChart `days`, `lines { id, label, look, points { day, size, title }[] }[]`, `marks?`
// - BarList `rows { id, label, value, line?, size }[]`, `top?`
// - DateStepper `title`, `back` and `forward` as the web's: { label, onPress? }, none: the arrow is off
// Its own on the phone:
// - ColumnChart `columns { id, label, title, top, value?, bars { id, tone: "solid" | "light" | "gray", size }[] }[]`
// - MonthGrid `weekdays` (seven, Sunday first), `startsOn` 0 to 6, `days { day, amount, title, size, isToday?,
//   onPress? }[]`, `top?` (the best day); large text or a narrow screen: a list of the days with an amount
// - CompareTable `columns`, `rows { id, label, line, cells { text, marked?, markWords? }[] }[]`
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hold, keepPhoneProps, mount, press, readAloud } from "../testing/phone";
import * as door from "./index";

/** The person's screen and text size; react-native-web always says 1. */
const screen = vi.hoisted(() => ({ width: 393, fontScale: 1 }));
vi.mock("react-native", async (original) => ({
  ...keepPhoneProps(await original<object>()),
  useWindowDimensions: () => ({ height: 852, scale: 3, ...screen }),
}));
vi.mock("./haptic", () => ({ haptic: vi.fn() }));

afterEach(() => {
  Object.assign(screen, { width: 393, fontScale: 1 });
});

/** Not on the door yet: the props above are checked when it renders. */
const part = (name: string) => {
  const found = (door as Record<string, unknown>)[name];
  expect(found, `${name} on the door`).toBeDefined();
  return found as ComponentType<Record<string, unknown>>;
};
const broken = /NaN|Infinity|undefined|(width|height): ?-/;

const DAYS = [
  {
    day: 1,
    amount: "$118",
    title: "Tuesday, December 1: $118, 2 jobs",
    size: 0.5,
    onPress: vi.fn(),
  },
  { day: 2, amount: null, title: "Wednesday, December 2: no jobs", size: 0, onPress: vi.fn() },
  {
    day: 3,
    amount: "$0",
    title: "Thursday, December 3: $0, 1 job",
    size: 0,
    isToday: true,
    onPress: vi.fn(),
  },
  { day: 4, amount: null, title: "Friday, December 4", size: 0 },
];
const grid = { weekdays: ["S", "M", "T", "W", "T", "F", "S"], startsOn: 2, days: DAYS, top: 1 };

describe("phone chart parts: each value as text", () => {
  it("Given `ChartCard`, then the topic is above the title, and only the title is the heading", () => {
    const Card = part("ChartCard");

    const view = mount(<Card topic="Your days" title="Friday, December 18, was your best day" />);

    expect(view.one("heading").textContent).toBe("Friday, December 18, was your best day");
    expect(view.host.textContent).toBe("Your daysFriday, December 18, was your best day");
    view.done();
  });

  it("Given `RunningChart`, then its lines are named and each value is read aloud; values of 0 or none draw nothing broken", () => {
    const Running = part("RunningChart");
    const line = (id: string, look: string, sizes: number[]) => ({
      id,
      label: id,
      look,
      points: sizes.map((size, index) => ({
        day: index + 1,
        size,
        title: `${id} ${index + 1}: $${size * 100}`,
      })),
    });
    const draw = (lines: unknown[]) =>
      mount(<Running days={31} lines={lines} marks={[{ day: 2, label: "Today" }]} />);

    const full = draw([line("December", "solid", [0, 0.6]), line("November", "thin", [0.1, 1])]);
    const others = [draw([line("December", "solid", [0, 0])]), draw([])];

    const spoken = readAloud(full.host);
    for (const text of [
      "December 1: $0",
      "December 2: $60",
      "November 1: $10",
      "November 2: $100",
    ]) {
      expect(spoken).toContain(text);
    }
    expect(full.host.textContent).toMatch(/December.*November.*Today/s);
    for (const view of [full, ...others]) {
      expect(view.host.innerHTML).not.toMatch(broken);
      view.done();
    }
  });

  it("Given `BarList` and `ColumnChart`, then each value is read aloud, and with no `top` no bar has the full blue look", () => {
    const [List, Columns] = [part("BarList"), part("ColumnChart")];
    const rows = [
      {
        id: "a",
        label: "Safe opening",
        value: "$162 a job",
        line: "2 jobs, too few to compare",
        size: 1,
      },
      { id: "b", label: "Smart lock install", value: "$77 a job", line: "4 jobs", size: 0.5 },
    ];
    const columns = (top: boolean) => [
      {
        id: "10",
        label: "Oct",
        title: "October: $2,970",
        top: false,
        bars: [{ id: "a", tone: "gray", size: 0.8 }],
      },
      {
        id: "11",
        label: "Nov",
        title: "November: $3,457",
        top,
        bars: [{ id: "a", tone: top ? "solid" : "gray", size: 1 }],
      },
    ];

    const list = mount(<List rows={rows} top="b" />);
    const noTop = mount(<List rows={rows} top={null} />);
    const chart = mount(<Columns columns={columns(true)} />);
    const zero = mount(
      <Columns columns={[{ ...columns(false)[0], bars: [{ id: "a", tone: "gray", size: 0 }] }]} />,
    );

    expect(readAloud(list.host)).toMatch(
      /Safe opening.*\$162 a job.*too few.*Smart lock.*\$77 a job/s,
    );
    expect(readAloud(chart.host)).toMatch(/October: \$2,970.*November: \$3,457/s);
    expect(list.host.innerHTML).not.toBe(noTop.host.innerHTML);
    for (const view of [list, noTop, chart, zero]) {
      expect(view.host.innerHTML).not.toMatch(broken);
      view.done();
    }
  });

  it("Given `CompareTable`, then the best pay is said in words, not by color alone", () => {
    const Table = part("CompareTable");
    const cells = [{ text: "$51" }, { text: "$69", marked: true, markWords: "best pay" }];

    const view = mount(
      <Table
        columns={["Job type", "Bright Home", "Apex"]}
        rows={[{ id: "lockout", label: "Lockout", line: "12 and 6 jobs", cells }]}
      />,
    );

    expect(readAloud(view.host)).toMatch(/Lockout.*12 and 6 jobs.*\$51.*\$69.*best pay/s);
    view.done();
  });
});

describe("phone MonthGrid", () => {
  it("Given a tech taps a day, then that day opens; a day after today is no button", () => {
    const Grid = part("MonthGrid");
    const view = mount(<Grid {...grid} />);
    const buttons = view.all("button");

    press(buttons[0] as HTMLElement);

    expect(buttons.map(readAloud)).toEqual(DAYS.slice(0, 3).map(({ title }) => title));
    expect(DAYS[0]?.onPress).toHaveBeenCalledTimes(1);
    expect(DAYS[2]?.onPress).not.toHaveBeenCalled();
    view.done();
  });

  it("Given a day with no job and one that paid $0, then only the second shows an amount", () => {
    const Grid = part("MonthGrid");

    const view = mount(<Grid {...grid} />);

    const shown = view.all("button").map((button) => button.textContent);
    expect(shown).toEqual(["1$118", "2", "3$0"]);
    view.done();
  });

  it.each([
    ["320 wide", { width: 320, fontScale: 1 }],
    ["320 wide with large text", { width: 320, fontScale: 1.5 }],
    ["text doubled", { width: 393, fontScale: 2 }],
  ])("Given %s, then the calendar is a list of days worked and nothing is cut", (_, size) => {
    const Grid = part("MonthGrid");
    Object.assign(screen, size);

    const view = mount(<Grid {...grid} />);

    const rows = view.all("button");
    expect(rows).toHaveLength(2);
    expect(rows.map(readAloud).join(" ")).toMatch(/December 1.*\$118.*December 3.*\$0/s);
    expect(view.host.textContent).not.toMatch(/December [24]/);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-26-1745-app-speed, "A press can be seen"
  it.each([
    ["the calendar", { width: 393, fontScale: 1 }, "opacity-60"],
    ["the list", { width: 320, fontScale: 1 }, "bg-bg-selected"],
  ])(
    "Given a finger on a day of %s, then that day looks pressed until the finger lifts",
    async (_, size, look) => {
      const Grid = part("MonthGrid");
      Object.assign(screen, size);
      const view = mount(<Grid {...grid} />);
      const [day, other] = view.all("button") as [HTMLElement, HTMLElement];

      const lift = await hold(day);

      expect(day.outerHTML).toContain(look);
      expect(other.outerHTML).not.toContain(look);
      await lift();
      expect(day.outerHTML).not.toContain(look);
      view.done();
    },
  );
});

describe("phone DateStepper", () => {
  it("Given the arrows, then each is a button with its own words, and there is no next in the running month", () => {
    const Stepper = part("DateStepper");
    const back = { label: "Month before", onPress: vi.fn() };
    const forward = { label: "Next month" };

    const view = mount(<Stepper title="December" back={back} forward={forward} />);
    const [first, next] = view.all("button") as [HTMLElement, HTMLElement];
    press(first);
    press(next);

    expect(view.host.textContent).toContain("December");
    expect([first, next].map(readAloud)).toEqual(["Month before", "Next month"]);
    expect([first, next].map((arrow) => arrow.getAttribute("aria-disabled"))).toEqual([
      null,
      "true",
    ]);
    expect(back.onPress).toHaveBeenCalledTimes(1);
    view.done();
  });
});
