// Web ChartLegend: the three looks of an amount's parts (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartLegend } from "./ChartLegend";

const meta: Meta = {
  title: "Web/ChartLegend",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

export const Tones: StoryObj = {
  render: () => (
    <div className="bg-bg-surface p-6 font-sans">
      <ChartLegend
        items={[
          { label: "You kept", tone: "solid" },
          { label: "Techs' pay", tone: "striped" },
          { label: "Parts", tone: "gray" },
        ]}
      />
    </div>
  ),
};
