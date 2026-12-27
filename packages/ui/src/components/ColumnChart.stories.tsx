// Phone ColumnChart: months and week days (design/v4/insights/phone-my-month*.png, phone-my-week.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { ColumnChart } from "./ColumnChart";

const meta: Meta = { title: "Phone/ColumnChart" };
export default meta;

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BRIGHT = [0.78, 0.76, 0.6, 0.86, 1, 0.63];
const APEX = [0, 0, 0.2, 0.25, 0.28, 0.33];

export const Months: StoryObj = {
  render: () => (
    <ChartCard topic="Month by month" title="November was your best month">
      <ColumnChart
        columns={MONTHS.map((label, index) => ({
          id: label,
          label,
          title: label,
          top: label === "Nov",
          ...(label === "Nov" && { value: "$3,457" }),
          bars: [{ id: label, tone: label === "Nov" ? "solid" : "gray", size: BRIGHT[index] ?? 0 }],
        }))}
      />
    </ChartCard>
  ),
};

export const TwoEmployers: StoryObj = {
  render: () => (
    <ChartCard
      topic="Month by month"
      title="Best months: November at Bright Home, December at Apex"
    >
      <ColumnChart
        columns={MONTHS.map((label, index) => ({
          id: label,
          label,
          title: label,
          top: false,
          ...(label === "Nov" && { value: "$3,457" }),
          bars: [
            { id: "bright", tone: "solid", size: BRIGHT[index] ?? 0 },
            { id: "apex", tone: "light", size: APEX[index] ?? 0 },
          ],
        }))}
        legend={[
          { label: "Bright Home", tone: "solid" },
          { label: "Apex", tone: "light" },
        ]}
      />
    </ChartCard>
  ),
};

export const Stacked: StoryObj = {
  render: () => (
    <ChartCard topic="Where the money went" title="You keep $55 of every $100 you charge">
      <ColumnChart
        isStacked
        columns={MONTHS.map((label, index) => ({
          id: label,
          label,
          title: label,
          top: label === "Dec",
          bars: [
            { id: "kept", tone: "solid", size: 0.55 * (BRIGHT[index] ?? 0) },
            { id: "pay", tone: "striped", size: 0.32 * (BRIGHT[index] ?? 0) },
            { id: "parts", tone: "gray", size: 0.1 * (BRIGHT[index] ?? 0) },
          ],
        }))}
        legend={[
          { label: "You kept", tone: "solid" },
          { label: "Techs' pay", tone: "striped" },
          { label: "Parts", tone: "gray" },
        ]}
      />
    </ChartCard>
  ),
};

const CAME_BACK = [20, 30, 23, 31, 24, 3];
const NEW = [62, 68, 63, 66, 81, 67];

export const StackedNumbers: StoryObj = {
  render: () => (
    <ChartCard
      topic="New and returning"
      title="23 of every 100 jobs are from past customers, same as November"
    >
      <ColumnChart
        isStacked
        columns={MONTHS.map((label, index) => ({
          id: label,
          label,
          title: `${label} · Came back ${CAME_BACK[index]} · New ${NEW[index]}`,
          top: label === "Dec",
          bars: [
            {
              id: "back",
              tone: "solid",
              size: (CAME_BACK[index] ?? 0) / 105,
              number: String(CAME_BACK[index]),
            },
            { id: "new", tone: "gray", size: (NEW[index] ?? 0) / 105, number: String(NEW[index]) },
          ],
        }))}
        legend={[
          { label: "Came back", tone: "solid" },
          { label: "New", tone: "gray" },
        ]}
      />
    </ChartCard>
  ),
};
