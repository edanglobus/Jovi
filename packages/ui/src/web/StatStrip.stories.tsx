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
