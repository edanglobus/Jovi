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

const news = [
  { label: "Revenue", value: "$18,420", line: "↑ 12% vs Oct", lineTone: "good" as const },
  { label: "Jobs", value: "142", line: "↓ 8", lineTone: "bad" as const },
  { label: "Business profit", value: "$9,870", line: "Same as Oct" },
];

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <StatStrip items={items} />
      <StatStrip items={news} />
      <div className="w-[342px]">
        <StatStrip items={items} />
      </div>
    </div>
  ),
};

const bars = [0.8, 0.86, 0.85, 0.92, 1, 0.83].map((size, index) => ({ size, top: index === 5 }));
const drawn = [
  { label: "Charged", value: "$19,065", line: "$16,260 by Nov 22", bars },
  { label: "Jobs done", value: "87", line: "78 by Nov 22", bars },
  { label: "Average job", value: "$219", line: "$208 by Nov 22", bars },
  { label: "Canceled", value: "5", line: "5% of jobs, 7% by Nov 22", bars },
];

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
