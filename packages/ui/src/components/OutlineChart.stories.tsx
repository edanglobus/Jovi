// Phone OutlineChart: the cards of a business with no closed job (design/v4/empty-states/phone-insights.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { OutlineChart } from "./OutlineChart";

const meta: Meta = { title: "Phone/OutlineChart" };
export default meta;

export const Line: StoryObj = {
  render: () => (
    <ChartCard
      tint
      topic="You kept so far"
      title="$0"
      line="Your line starts with the first closed job."
    >
      <OutlineChart look="line" />
    </ChartCard>
  ),
};

export const Bars: StoryObj = {
  render: () => (
    <ChartCard topic="Job types" title="Which jobs bring the most">
      <OutlineChart look="bars" />
    </ChartCard>
  ),
};
