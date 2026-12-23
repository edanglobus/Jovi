// Phone BarList: what pays best, with one too few to compare (design/v4/insights/phone-my-month.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";

const meta: Meta = { title: "Phone/BarList" };
export default meta;

export const JobTypes: StoryObj = {
  render: () => (
    <ChartCard topic="What pays you best" title="Smart lock install pays you $77 a job">
      <BarList
        top="smart"
        rows={[
          {
            id: "safe",
            label: "Safe opening",
            value: "$162 a job",
            line: "2 jobs, $324 in all, too few to compare",
            size: 1,
            isGray: true,
          },
          {
            id: "smart",
            label: "Smart lock install",
            value: "$77 a job",
            line: "4 jobs, $307 in all",
            size: 0.48,
          },
          {
            id: "car",
            label: "Car key",
            value: "$71 a job",
            line: "8 jobs, $564 in all",
            size: 0.44,
          },
        ]}
      />
    </ChartCard>
  ),
};
