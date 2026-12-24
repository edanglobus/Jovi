// Phone HeatGrid: the busy hours, and a month with none (design/v4/insights/phone-insights.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { HeatGrid, HeatLegend } from "./HeatGrid";

const meta: Meta = { title: "Phone/HeatGrid" };
export default meta;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = ["6 AM", "8 AM", "10 AM", "12 PM", "2 PM", "4 PM", "6 PM", "8 PM", "10 PM", "12 AM"];
const FRIDAY = 4;
const rows = (jobs: (day: number, hour: number) => number) =>
  HOURS.map((label, hour) => ({
    label,
    cells: DAYS.map((day, index) => ({
      size: jobs(index, hour) / 10,
      title: `${day}, ${label}: ${jobs(index, hour)} jobs`,
    })),
  }));

const columns = DAYS.map((day) => day.slice(0, 1));

export const Busy: StoryObj = {
  render: () => (
    <ChartCard topic="When customers need you" title="Friday, 4 to 8 PM, is your busiest time">
      <HeatGrid
        columns={columns}
        rows={rows((day, hour) =>
          day === FRIDAY && (hour === 5 || hour === 6) ? hour + 4 : (day * 3 + hour * 5) % 7,
        )}
      />
      <HeatLegend from="Quiet" to="Busy" />
    </ChartCard>
  ),
};

export const Empty: StoryObj = {
  render: () => (
    <ChartCard topic="When customers need you" title="No jobs done to compare">
      <HeatGrid columns={columns} rows={rows(() => 0)} />
      <HeatLegend from="Quiet" to="Busy" />
    </ChartCard>
  ),
};
