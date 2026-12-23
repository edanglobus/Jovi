// Phone StatStrip: four numbers of a month (design/v4/insights/phone-my-month.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { StatStrip } from "./StatStrip";

const meta: Meta = { title: "Phone/StatStrip" };
export default meta;

export const Four: StoryObj = {
  render: () => (
    <StatStrip
      items={[
        { label: "Jobs done", value: "32", line: "on 17 days" },
        { label: "Per job", value: "$68", line: "$69 by Nov 22" },
        { label: "Per day worked", value: "$128", line: "$157 by Nov 22" },
        { label: "Canceled", value: "3", line: "of 35 jobs" },
      ]}
    />
  ),
};
