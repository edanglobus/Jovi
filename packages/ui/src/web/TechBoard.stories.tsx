// Web TechBoard: a day of four techs, and one with more people than fit, a tech picked.
import type { DayBar } from "@jovi/shared";
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { TechBoard, type TechBoardLine } from "./TechBoard";

const nothing = () => undefined;
const HOURS = ["8 AM", "10 AM", "12 PM", "2 PM", "4 PM"].map((text, i) => ({ text, at: i * 20 }));
const WORDS = { everyone: "Everyone", off: "Off", all: "All 8 techs", fewer: "Fewer" };

const bar = (id: string, start: number, width: number, parts: Partial<DayBar> = {}): DayBar => ({
  id,
  start,
  width,
  look: "open",
  lane: 0,
  of: 1,
  ...parts,
});
const line = (name: string, bars: DayBar[], parts: Partial<TechBoardLine> = {}): TechBoardLine => ({
  techId: name,
  name,
  isPicked: false,
  isOff: false,
  bars,
  label: `${name}, ${bars.length} jobs`,
  ...parts,
});

const LINES = [
  line("No tech", [bar("a", 55, 10, { look: "needs_tech" })], { techId: null }),
  line("Chris", [bar("b", 5, 15, { look: "done" }), bar("c", 70, 10)]),
  line("Dana", [bar("d", 35, 15, { look: "active" })]),
  line("Mike", [bar("e", 60, 20, { of: 2 }), bar("f", 65, 20, { lane: 1, of: 2 })]),
  line("Sam", [], { isOff: true }),
];
const MANY = [
  ...LINES,
  ...["Alexandria", "Omar", "Priya", "Tess"].map((name) =>
    line(name, [bar(name, 20, 10)], { isPicked: name === "Tess" }),
  ),
];

const board = (lines: TechBoardLine[]) => (
  <div className="max-w-[390px] bg-bg-page p-4 font-sans">
    <TechBoard
      label="Techs today"
      hours={HOURS}
      now={42}
      lines={lines}
      words={WORDS}
      onPick={nothing}
    />
  </div>
);

const meta: Meta = { title: "Web/TechBoard" };
export default meta;

export const Default: StoryObj = { render: () => board(LINES) };
export const ManyTechsOnePicked: StoryObj = { render: () => board(MANY) };
