// Phone NumberColumns: two employers side by side in the blue card (design/v4/insights/phone-my-month-employers.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { NumberColumns } from "./NumberColumns";

const meta: Meta = { title: "Phone/NumberColumns" };
export default meta;

export const TwoEmployers: StoryObj = {
  render: () => (
    <ChartCard
      tint
      amount={false}
      topic="You earned this month"
      title="Bright Home gives you the most work. Apex pays $8 more a job."
    >
      <NumberColumns
        columns={[
          {
            id: "bright",
            name: "Bright Home",
            tone: "solid",
            amount: "$2,179",
            lines: ["32 jobs", "$68 a job", "35% share"],
          },
          {
            id: "apex",
            name: "Apex",
            tone: "light",
            amount: "$1,147",
            lines: ["15 jobs", "$76 a job", "40% share"],
          },
        ]}
      />
    </ChartCard>
  ),
};
