// Web RunningChart: a running month with booked jobs, a finished one, and a narrow card (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { RunningChart, type RunningChartLine } from "./RunningChart";

const line = (
  id: string,
  look: RunningChartLine["look"],
  from: number,
  sizes: number[],
): RunningChartLine => ({
  id,
  label: id,
  look,
  points: sizes.map((size, index) => ({
    day: from + index,
    size,
    title: `$${Math.round(size * 12000)}`,
  })),
});
const grow = (days: number, end: number) =>
  Array.from({ length: days }, (_, index) => {
    const part = index / (days - 1);
    return end * (part + 0.06 * Math.sin(part * 9) * part);
  });

const december = line("December", "solid", 1, grow(22, 0.84));
const booked = line(
  "Booked",
  "dotted",
  22,
  [0.875, 0.88, 0.89, 0.9, 0.91, 0.92, 0.93, 0.94, 0.94, 0.94],
);
const november = line("November", "thin", 1, grow(30, 0.97));
const marks = [
  { day: 1, label: "Dec 1" },
  { day: 22, label: "Today", strong: true },
  { day: 31, label: "Dec 31" },
];

const running = (
  <ChartCard
    tint
    topic="You kept this month"
    title="$10,474"
    line="About $11,755 by December 31, with the 11 jobs already booked"
  >
    <RunningChart days={31} lines={[december, booked, november]} marks={marks} dayLabel="Day" />
  </ChartCard>
);

const meta: Meta = {
  title: "Web/RunningChart",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

export const Months: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <div className="w-[412px]">{running}</div>
      <div className="w-[412px]">
        <ChartCard tint topic="You kept in November" title="$12,417">
          <RunningChart
            days={30}
            lines={[{ ...november, look: "solid" }]}
            marks={[
              { day: 1, label: "Nov 1" },
              { day: 30, label: "Nov 30" },
            ]}
          />
        </ChartCard>
      </div>
      <div className="w-[300px]">{running}</div>
    </div>
  ),
};
