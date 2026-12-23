// Web ColumnChart: six months in parts, plain and as links, wide and narrow (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { ColumnChart } from "./ColumnChart";

const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec so far"];
const months = MONTHS.map((label, index) => {
  const size = 0.7 + ((index * 7) % 5) / 20;
  return {
    id: label,
    label,
    title: `${label}: Charged $${Math.round(size * 24)}K`,
    top: index === 5,
    tip: {
      title: label,
      rows: [{ label: "Charged", value: `$${Math.round(size * 24)}K` }],
    },
    parts: [
      { tone: "solid" as const, size: size * 0.55 },
      { tone: "striped" as const, size: size * 0.32 },
      { tone: "gray" as const, size: size * 0.13 },
    ],
  };
});
const links = months.map((month) => ({
  ...month,
  href: `#${month.id}`,
  name: `Open ${month.label} jobs`,
}));
const scale = [0, 8, 16, 24].map((thousands) => ({
  label: thousands === 0 ? "$0" : `$${thousands}K`,
  size: thousands / 24,
}));

const meta: Meta = {
  title: "Web/ColumnChart",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

/** Money kept, techs' pay and parts over a scale (Figma 375:5730). */
export const Stacked: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <ChartCard topic="Where the money went" title="You keep $55 of every $100 you charge">
        <ColumnChart columns={months} scale={scale} />
      </ChartCard>
      <div className="w-[320px]">
        <ChartCard topic="Where the money went" title="You keep $55 of every $100 you charge">
          <ColumnChart columns={links} scale={scale} />
        </ChartCard>
      </div>
    </div>
  ),
};
