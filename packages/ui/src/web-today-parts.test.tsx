// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Colors and parts; Today): the web parts of the new look.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../testing/phone";
import { LOGO_LINE } from "./icons/logo-line";
import {
  DayCard,
  DayHours,
  JobLine,
  LogoLine,
  StepBar,
  StepCell,
  StepLine,
  TeamDay,
  TeamDayHours,
  TechCell,
} from "./web";

const buttons = (host: ParentNode) => [...host.querySelectorAll("button")];

describe("@jovi/ui/web LogoLine", () => {
  it.each([
    { done: 0, rest: null, isWhole: false },
    { done: 2, rest: 0.75, isWhole: false },
    { done: 8, rest: 0, isWhole: true },
  ])(
    "Given $done of 8 jobs done, then that part of the line is drawn and the dot is white only when all are",
    (one) => {
      const { host, done } = mount(<LogoLine done={one.done} all={8} size={42} />);

      const drawn =
        host.querySelectorAll("path").item(1)?.getAttribute("stroke-dashoffset") ?? null;

      if (one.rest === null) expect(drawn).toBeNull();
      else expect(Number(drawn)).toBeCloseTo(LOGO_LINE.length * one.rest);
      expect(host.querySelector("circle")?.classList.contains("fill-day-text")).toBe(one.isWhole);
      done();
    },
  );
});

describe("@jovi/ui/web DayCard", () => {
  it("Given a late tech, then a screen reader hears the progress, the words, what the button is for and each number with its name", () => {
    const onPress = vi.fn();
    const { host, done } = mount(
      <DayCard
        progress={{ label: "3 of 8 jobs done", done: 3, all: 8 }}
        title="Chris is 25 min late"
        line="Owen Clark, 11:45 AM"
        action={{ label: "Call", spoken: "Call Chris", onPress }}
        numbers={[{ value: "$1,575", label: "booked", notes: ["$1,450 + tax"] }]}
      />,
    );

    press(buttons(host)[0] as HTMLElement);

    expect(readAloud(host)).toBe(
      "3 of 8 jobs done Chris is 25 min late Owen Clark, 11:45 AM Call Chris booked, $1,450 + tax $1,575",
    );
    expect(onPress).toHaveBeenCalledTimes(1);
    done();
  });
});

describe("@jovi/ui/web StepBar", () => {
  it("Given a narrow window, then the dot stays on the line of the last step", () => {
    const part = { color: "done", count: 2, spoken: "2 jobs" } as const;
    const { host, done } = mount(
      <StepBar
        label="Show only one step"
        onPress={() => undefined}
        parts={[
          { ...part, id: "needs_tech", label: "Needs a tech" },
          { ...part, id: "done", label: "Done" },
        ]}
      />,
    );
    const dot = host.querySelector(".size-3\\.5");
    expect(dot?.parentElement?.querySelector("button")?.textContent).toBe("Done 2");
    done();
  });

  it("Given one step shows alone, then only it is pressed, and a press gives the step's id", () => {
    const onPress = vi.fn();
    const part = { color: "done", count: 2 } as const;
    const { host, done } = mount(
      <StepBar
        label="Show only one step"
        onPress={onPress}
        parts={[
          { ...part, id: "needs_tech", label: "Needs a tech", spoken: "Needs a tech, 2 jobs" },
          { ...part, id: "done", label: "Done", spoken: "Done, 2 jobs", on: true },
        ]}
      />,
    );

    press(buttons(host)[0] as HTMLElement);

    expect(buttons(host).map((one) => one.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(buttons(host).map((one) => one.textContent)).toEqual(["Needs a tech 2", "Done 2"]);
    expect(onPress.mock.calls).toEqual([["needs_tech"]]);
    // The one not shown keeps its color as words on the card, never faded white (AA).
    expect(buttons(host)[0]?.className).toContain("text-step-done-text");
    expect(buttons(host)[0]?.className).not.toContain("text-step-on");
    done();
  });
});

describe("@jovi/ui/web StepLine", () => {
  it("Given one step passed, then it shows its time, the others show none, and one sentence is read", () => {
    const { host, done } = mount(
      <StepLine
        label="Accepted at 10:52 AM. Next: On the way"
        passed={1}
        steps={[
          { label: "Accepted", color: "accepted", time: "10:52 AM" },
          { label: "On the way", color: "onTheWay", time: "old" },
        ]}
      />,
    );

    expect(host.textContent).toBe("Accepted10:52 AMOn the way");
    expect(readAloud(host)).toBe("Accepted at 10:52 AM. Next: On the way");
    // Bold is the step the job is at, not the one it waits for (B957).
    const isBold = (label: string) =>
      [...host.querySelectorAll("div")]
        .find((one) => one.children.length === 0 && one.textContent === label)
        ?.className.includes("font-[600]");
    expect([isBold("Accepted"), isBold("On the way")]).toEqual([true, false]);
    done();
  });
});

describe("@jovi/ui/web TeamDay and TechCell", () => {
  it("Given a tech's day, then their name and where they are is read, not the drawing", () => {
    const { host, done } = mount(
      <TeamDay
        name="Mike Reyes"
        shownName="Mike"
        line="At Lucy Hale's"
        bars={[{ id: "a", start: 10, width: 8, color: "done" }]}
        now={42}
      />,
    );

    expect(readAloud(host)).toBe("Mike At Lucy Hale's");
    expect(host.innerHTML).toContain("42%");
    done();
  });

  it("Given a job with no tech, then its button is Assign, read with the customer's name; given the tech is fixed, then the tech is only words", () => {
    const parts = { label: "Assign Nina Patel", assign: "Assign", choices: [], onPick: vi.fn() };
    const none = mount(<TechCell {...parts} tech={null} />);
    const fixed = mount(
      <TechCell {...parts} isFixed tech={{ name: "Dana Stone", shownName: "Dana" }} />,
    );

    expect(buttons(none.host).map((one) => [one.textContent, readAloud(one)])).toEqual([
      ["Assign", "Assign Nina Patel"],
    ]);
    expect(buttons(fixed.host)).toEqual([]);
    expect(readAloud(fixed.host)).toBe("Dana");
    none.done();
    fixed.done();
  });

  it("Given a tech whose list is not read yet, then the button is there and says who has the job and what it does", () => {
    const { host, done } = mount(
      <TechCell
        tech={{ name: "Dana Stone", shownName: "Dana" }}
        label="Change the tech of Grace Kim"
        assign="Assign"
        choices={[]}
        onPick={vi.fn()}
      />,
    );

    expect(buttons(host).map(readAloud)).toEqual(["Dana. Change the tech of Grace Kim"]);
    done();
  });

  it("Given the list of who can take it, when a person is picked, then their id comes back", async () => {
    const onPick = vi.fn();
    const { done } = mount(
      <TechCell
        defaultOpen
        tech={{ name: "Dana Stone" }}
        label="Change the tech of Grace Kim"
        assign="Assign"
        onPick={onPick}
        choices={[
          { id: "mike", name: "Mike Reyes", line: "Free from about 12:30", mark: "Free first" },
          { id: "me", name: "Sam Carter", title: "I'll take it", line: "You're free then" },
        ]}
      />,
    );
    const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];

    press(items[1] as HTMLElement);

    expect(items.map(readAloud)).toEqual([
      "Mike Reyes Free from about 12:30 Free first",
      "I'll take it You're free then",
    ]);
    expect(onPick.mock.calls).toEqual([["me"]]);
    done();
  });
});

const LATE = <StepCell {...{ color: "late", children: "25 min late" }} />;

describe("@jovi/ui/web JobLine", () => {
  it("Given a job of the reader, then its time, customer, You, place, price and cell are read in order, and its name opens it", () => {
    const onOpen = vi.fn();
    const { host, done } = mount(
      <JobLine
        time="1:00 PM"
        title="Grace Kim"
        mark="You"
        line="Lock change, 9 Meisel Ave"
        price="$320"
        cell={LATE}
        onOpen={onOpen}
      />,
    );

    press(buttons(host)[0] as HTMLElement);

    expect(readAloud(host)).toBe(
      "1:00 PM Grace Kim You Lock change, 9 Meisel Ave $320 25 min late",
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
    done();
  });

  it("Given it is being sent, then it is busy; with nothing to open, its name is only words", () => {
    const { host, done } = mount(<JobLine time="1:00 PM" title="Grace Kim" isMoving />);

    expect(host.querySelector("li")?.getAttribute("aria-busy")).toBe("true");
    expect(buttons(host)).toHaveLength(0);
    done();
  });
});

describe("@jovi/ui/web DayHours", () => {
  it("Given two jobs at the same time, then they share the width, a short one still has room for its words, and each opens", () => {
    const onOpen = vi.fn();
    const job = { minutes: 15, line: "Rekey, 9:00 AM", color: "done", onOpen } as const;
    const { host, done } = mount(
      <DayHours
        label="Your day"
        day="2026-12-28"
        opensAt={9}
        fromHour={8}
        hours={["8 AM", "9 AM", "10 AM"]}
        nowMinute={null}
        jobs={[
          { ...job, id: "a", title: "Alice Wong", startMinute: 540, lane: { lane: 0, of: 2 } },
          { ...job, id: "b", title: "Tom Reed", startMinute: 540, lane: { lane: 1, of: 2 } },
        ]}
      />,
    );

    const [first, second] = [...host.querySelectorAll<HTMLElement>("button")];
    if (!first || !second) throw new Error("Two jobs, two buttons");
    press(second);

    expect(first.style.inlineSize).toBe("50%");
    expect(second.style.insetInlineStart).toBe("50%");
    expect(first.style.insetBlockStart).toBe("53px");
    expect(Number.parseInt(first.style.blockSize, 10)).toBeGreaterThanOrEqual(40);
    expect(readAloud(host.querySelector("ul") as HTMLElement)).toBe(
      "Alice Wong Rekey, 9:00 AM Tom Reed Rekey, 9:00 AM",
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(host.querySelector("section")?.scrollTop).toBe(52);
    done();
  });
});

describe("@jovi/ui/web TeamDayHours", () => {
  const hours = Array.from({ length: 25 }, (_, hour) => `h${hour}`);
  const shown = (opensAt: number) =>
    mount(
      <TeamDayHours label="Hours" hours={hours} opensAt={opensAt} earlier="Earlier" later="Later">
        <TeamDay name="Mike Reyes" line="Free now" bars={[]} now={null} />
      </TeamDayHours>,
    );
  const shiftOf = (host: HTMLElement) =>
    (host.firstElementChild as HTMLElement).style.getPropertyValue("--day-shift");

  it("Given the hour it opens at, then the lines start there; late in the day they end at midnight and Later is off", () => {
    const morning = shown(6);
    const night = shown(20);

    expect(shiftOf(morning.host)).toBe("25%");
    expect(Number.parseFloat(shiftOf(night.host))).toBeCloseTo((14 / 24) * 100);
    const off = ({ host }: typeof morning) =>
      buttons(host).map((one) => one.getAttribute("aria-disabled"));
    expect(off(morning)).toEqual(["false", "false"]);
    expect(off(night)).toEqual(["false", "true"]);
    morning.done();
    night.done();
  });
});
