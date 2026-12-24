// Web StatStrip: the day in one line, wide and narrow (Figma 334:3648, design/v4/ux-review/web-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { StatStrip } from "./StatStrip";

const items = [
  { label: "Jobs today", value: "4", line: "1 done, 1 in progress" },
  { label: "Booked", value: "$895.00", line: "from 4 jobs" },
  { label: "Collected", value: "$240.00", line: "from 1 job" },
  { label: "Techs owe you", value: "$416.50", line: "Settle-up day is Friday" },
];

const meta: Meta = {
  title: "Web/StatStrip",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3648",
  },
};
export default meta;

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <StatStrip items={items} />
      <div className="w-[342px]">
        <StatStrip items={items} />
      </div>
    </div>
  ),
};

const MONTHS = ["July", "August", "September", "October", "November", "December so far"];
const bars = [0.8, 0.86, 0.85, 0.92, 1, 0.83].map((size, index) => ({
  size,
  title: `${MONTHS[index]}: ${Math.round(size * 100)}% of the highest`,
  top: index === 5,
}));
const drawn = [
  { label: "Charged", value: "$19,065", line: "$16,260 by Nov 22", bars },
  { label: "Jobs done", value: "87", line: "78 by Nov 22", bars },
  { label: "Average job", value: "$219", line: "$208 by Nov 22", bars },
  { label: "Canceled", value: "5", line: "5% of jobs, 7% by Nov 22", bars },
];

/** Lines between numbers with no bars (Figma 375:7339). */
export const Divided: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <StatStrip items={items} divided />
      <div className="w-[342px]">
        <StatStrip items={items} divided />
      </div>
    </div>
  ),
};

/** With the months behind each number (Figma 375:5730). */
export const WithBars: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <StatStrip items={drawn} />
      <div className="w-[342px]">
        <StatStrip items={drawn} />
      </div>
    </div>
  ),
};
