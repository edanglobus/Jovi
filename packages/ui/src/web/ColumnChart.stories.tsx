// Web ColumnChart: a week of links, and a day of hours wide and narrow (Figma 303:1937).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { ColumnChart } from "./ColumnChart";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const week = DAYS.map((label, index) => ({
  id: label,
  label,
  title: `${label} · ${index + 3} jobs`,
  size: label === "Sat" ? 1 : index / 8,
  top: label === "Sat",
  href: `#${label}`,
  name: `Open ${label} jobs`,
}));

const HOURS = ["8a", "9a", "10a", "11a", "12p", "1p", "2p", "3p", "4p", "5p", "6p", "7p"];
const hours = HOURS.map((label, index) => ({
  id: label,
  label,
  title: `${label} · ${index} jobs`,
  size: label === "9a" ? 1 : index / 14,
  top: label === "9a",
}));

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec so far"];
const months = MONTHS.map((label, index) => {
  const size = 0.7 + ((index * 7) % 5) / 20;
  return {
    id: label,
    label,
    title: `${label}: Charged $${Math.round(size * 24)}K`,
    size,
    top: index === 5,
    parts: [
      { tone: "solid" as const, size: size * 0.55 },
      { tone: "striped" as const, size: size * 0.32 },
      { tone: "gray" as const, size: size * 0.13 },
    ],
  };
});
const scale = [0, 8, 16, 24].map((thousands) => ({
  label: thousands === 0 ? "$0" : `$${thousands}K`,
  size: thousands / 24,
}));

const meta: Meta = {
  title: "Web/ColumnChart",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1937",
  },
};
export default meta;

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <ChartCard title="By weekday">
        <ColumnChart columns={week} />
      </ChartCard>
      <ChartCard title="By hour">
        <ColumnChart columns={hours} />
      </ChartCard>
      <div className="w-[300px]">
        <ChartCard title="By hour">
          <ColumnChart columns={hours} />
        </ChartCard>
      </div>
    </div>
  ),
};

/** Money kept, techs' pay and parts over a scale (Figma 375:5730). */
export const Stacked: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <ChartCard topic="Where the money went" title="You keep $55 of every $100 you charge">
        <ColumnChart columns={months} scale={scale} />
      </ChartCard>
      <div className="w-[320px]">
        <ChartCard topic="Where the money went" title="You keep $55 of every $100 you charge">
          <ColumnChart columns={months} scale={scale} />
        </ChartCard>
      </div>
    </div>
  ),
};
