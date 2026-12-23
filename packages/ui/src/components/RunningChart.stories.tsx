// Phone RunningChart: the month against the one before, with booked jobs (design/v4/insights/phone-my-month.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { RunningChart, type RunningChartLine } from "./RunningChart";

const meta: Meta = { title: "Phone/RunningChart" };
export default meta;

/** Grows a bit unevenly from day `from` to day `to`. */
const line = (
  look: RunningChartLine["look"],
  label: string,
  [from, to]: [number, number],
  [low, high]: [number, number],
): RunningChartLine => ({
  id: label,
  label,
  look,
  points: Array.from({ length: to - from + 1 }, (_, index) => {
    const part = Math.floor((index / (to - from)) * 9) / 9;
    const size = low + (high - low) * part;
    return { day: from + index, size, title: `Day ${from + index}: $${Math.round(size * 3000)}` };
  }),
});

export const December: StoryObj = {
  render: () => (
    <ChartCard
      tint
      topic="You earned this month"
      title="$2,179"
      line="About $2,438 by December 31, with the 4 jobs you have booked"
    >
      <RunningChart
        days={31}
        lines={[
          line("solid", "December", [1, 22], [0.03, 0.63]),
          line("dotted", "Booked", [22, 31], [0.63, 0.7]),
          line("thin", "November", [1, 30], [0.05, 1]),
        ]}
        marks={[
          { day: 1, label: "Dec 1" },
          { day: 22, label: "Today", strong: true },
          { day: 31, label: "Dec 31" },
        ]}
      />
    </ChartCard>
  ),
};
