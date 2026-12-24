// Web SplitBar: two parts, three parts, nothing to split, and no words (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { SplitBar } from "./SplitBar";

const meta: Meta = {
  title: "Web/SplitBar",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

export const Parts: StoryObj = {
  render: () => (
    <div className="flex w-[360px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <SplitBar
        parts={[
          { id: "you", label: "Paid to you", value: "$10,455", size: 0.55, tone: "solid" },
          {
            id: "techs",
            label: "Paid to your techs",
            value: "$8,610",
            size: 0.45,
            tone: "striped",
          },
        ]}
      />
      <SplitBar
        parts={[
          { id: "a", label: "Kept", value: "$55", size: 0.55, tone: "solid" },
          { id: "b", label: "Techs", value: "$32", size: 0.32, tone: "striped" },
          { id: "c", label: "Parts", value: "$13", size: 0.13, tone: "gray" },
        ]}
      />
      <SplitBar
        parts={[
          { id: "you", label: "Paid to you", value: "$0", size: 0, tone: "solid" },
          { id: "techs", label: "Paid to your techs", value: "$0", size: 0, tone: "striped" },
        ]}
      />
      <SplitBar
        hideWords
        parts={[
          { id: "week", label: "Up to 7 days", value: "$425", size: 0.34, tone: "light" },
          { id: "month", label: "8 to 30 days", value: "$395", size: 0.32, tone: "solid" },
          { id: "older", label: "Over 30 days", value: "$420", size: 0.34, tone: "late" },
        ]}
      />
    </div>
  ),
};
