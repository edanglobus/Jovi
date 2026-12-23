// Web OutlineChart in the cards of Insights before the first closed job (design/v4/empty-states).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { OutlineChart } from "./OutlineChart";
import { ProgressBar } from "./ProgressBar";

const meta: Meta = {
  title: "Web/OutlineChart",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi" },
};
export default meta;

export const Looks: StoryObj = {
  render: () => (
    <div className="grid grid-cols-2 gap-6 bg-bg-page p-6 font-sans">
      <ChartCard tint topic="You kept so far" title="$0" line="Your line starts here.">
        <OutlineChart look="line" />
      </ChartCard>
      <ChartCard topic="Coming up" title="7 more jobs and this page can compare">
        <ProgressBar steps label="7 more jobs" value={3} max={10} />
      </ChartCard>
      <ChartCard topic="Job types" title="Which jobs bring the most">
        <OutlineChart look="bars" />
      </ChartCard>
      <ChartCard topic="When customers need you" title="Your busiest hours">
        <OutlineChart look="grid" />
      </ChartCard>
    </div>
  ),
};
