// Phone ChartCard: the tinted card with an amount, and a white one (design/v4/insights/phone-my-month.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { ChartCard } from "./ChartCard";

const meta: Meta = { title: "Phone/ChartCard" };
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <View style={{ gap: space.lg }}>
      <ChartCard
        tint
        topic="You earned this month"
        title="$2,179"
        line="About $2,438 by December 31, with the 4 jobs you have booked"
      />
      <ChartCard
        tint
        amount={false}
        topic="You earned this month"
        title="Bright Home gives you the most work. Apex pays $8 more a job."
      />
      <ChartCard topic="Your days" title="Friday, December 18, was your best day" />
      <ChartCard title="Your days" />
    </View>
  ),
};
