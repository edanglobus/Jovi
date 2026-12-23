// Web HeatGrid: a week by hours with its legend, and an empty one (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { HeatGrid, HeatLegend } from "./HeatGrid";

const HOURS = [
  "6 AM",
  "8 AM",
  "10 AM",
  "12 PM",
  "2 PM",
  "4 PM",
  "6 PM",
  "8 PM",
  "10 PM",
  "12 AM",
  "2 AM",
  "4 AM",
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const week = (sizeOf: (day: number, hour: number) => number) =>
  DAYS.map((label, day) => ({
    label,
    cells: HOURS.map((hour, index) => ({
      size: sizeOf(day, index),
      title: `${label} ${hour}: ${Math.round(sizeOf(day, index) * 14)} jobs`,
    })),
  }));

const busy = (
  <ChartCard
    topic="When customers need you"
    title="Friday, 4 to 8 PM, is your busiest time"
    action={<HeatLegend from="Quiet" to="Busy" />}
    note="Jobs by start time, October to December."
  >
    <HeatGrid
      columns={HOURS}
      rows={week((day, hour) => (day === 4 && hour === 6 ? 1 : ((day * 5 + hour * 3) % 9) / 11))}
    />
  </ChartCard>
);

const meta: Meta = {
  title: "Web/HeatGrid",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

export const Weeks: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <div className="w-[752px]">{busy}</div>
      <div className="w-[340px]">{busy}</div>
      <div className="w-[340px]">
        <ChartCard title="No jobs yet">
          <HeatGrid columns={HOURS} rows={week(() => 0)} />
        </ChartCard>
      </div>
    </div>
  ),
};
