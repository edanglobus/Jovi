import { describe, expect, it } from "vitest";
import type { CalendarBlock } from "./CalendarBlock";
import { calendarParts, isGroup } from "./calendar-groups";

const job = (id: string, startMinute: number, color: "done" | "accepted"): CalendarBlock => ({
  id,
  startMinute,
  minutes: 60,
  title: id,
  line: "",
  look: "taken",
  step: { color, words: color, isOver: color === "done" },
  onOpen: () => undefined,
});
const seen = (blocks: CalendarBlock[], width: number) =>
  calendarParts(blocks, width).map((part) => ({
    is: isGroup(part) ? `${part.jobs.length} ${part.kind}` : part.id,
    lane: `${part.lane.lane}/${part.lane.of}`,
  }));

describe("calendarParts", () => {
  it("Given done jobs at the same time, then they are one line that takes the whole width", () => {
    const done = [job("a", 540, "done"), job("b", 555, "done"), job("c", 570, "done")];

    expect(seen([...done, job("d", 630, "accepted")], 200)).toEqual([
      { is: "3 done", lane: "0/1" },
      { is: "d", lane: "0/1" },
    ]);
  });

  it("Given a done job alone, then it stays itself", () => {
    expect(seen([job("a", 540, "done"), job("b", 700, "done")], 200)).toEqual([
      { is: "a", lane: "0/1" },
      { is: "b", lane: "0/1" },
    ]);
  });

  it("Given done jobs with an open one between them, then each stays at its own time", () => {
    expect(
      seen([job("a", 540, "done"), job("b", 570, "accepted"), job("c", 610, "done")], 0),
    ).toEqual([
      { is: "a", lane: "0/2" },
      { is: "b", lane: "1/2" },
      { is: "c", lane: "0/2" },
    ]);
  });

  it("Given two open jobs at the same time, then side by side with room, and one block without", () => {
    const two = [job("a", 600, "accepted"), job("b", 600, "accepted"), job("c", 700, "accepted")];

    expect(seen(two, 190).map(({ lane }) => lane)).toEqual(["0/2", "1/2", "0/1"]);
    expect(seen(two, 0).map(({ lane }) => lane)).toEqual(["0/2", "1/2", "0/1"]);
    expect(seen(two, 120)).toEqual([
      { is: "2 open", lane: "0/1" },
      { is: "c", lane: "0/1" },
    ]);
  });
});
