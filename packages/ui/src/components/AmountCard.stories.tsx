// Phone AmountCard (design/v4/phone-money.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { AmountCard } from "./AmountCard";

const meta: Meta = { title: "Phone/AmountCard" };
export default meta;

export const Owed: StoryObj = {
  render: () => (
    <AmountCard label="Techs owe you" amount="$834.75" line="You owe 2 techs $281.00" />
  ),
};

export const Earned: StoryObj = {
  render: () => <AmountCard label="You earned this week" amount="$85.75" line="2 jobs" isGain />,
};

export const Settled: StoryObj = { render: () => <AmountCard label="All settled" /> };
