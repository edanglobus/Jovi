// Phone CompareTable: the same job at two and at three employers (design/v4/insights/phone-my-month-employers.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { CompareTable } from "./CompareTable";

const meta: Meta = { title: "Phone/CompareTable" };
export default meta;

const best = (text: string) => ({ text, marked: true, markWords: "Best pay" });

export const TwoEmployers: StoryObj = {
  render: () => (
    <ChartCard topic="The same job at each" title="Lockout pays $18 more at Apex">
      <CompareTable
        columns={["Job type", "Bright Home", "Apex"]}
        rows={[
          {
            id: "1",
            label: "Lockout",
            line: "12 and 6 jobs",
            cells: [{ text: "$51" }, best("$69")],
          },
          { id: "2", label: "Rekey", line: "6 and 4 jobs", cells: [{ text: "$63" }, best("$76")] },
          {
            id: "3",
            label: "Car key",
            line: "8 and 3 jobs",
            cells: [{ text: "$71" }, best("$83")],
          },
          {
            id: "4",
            label: "Smart lock install",
            line: "Too few to compare",
            cells: [{ text: "$77" }, { text: "$90" }],
          },
        ]}
      />
    </ChartCard>
  ),
};

export const ThreeEmployers: StoryObj = {
  render: () => (
    <ChartCard topic="The same job at each" title="Lockout pays $9 more at Apex">
      <CompareTable
        columns={["Job type", "Bright Home", "Apex", "Keyway"]}
        rows={[
          {
            id: "1",
            label: "Lockout",
            line: "12, 6 and 5 jobs",
            cells: [{ text: "$51" }, best("$69"), { text: "$60" }],
          },
          {
            id: "2",
            label: "Smart lock install",
            line: "Too few to compare",
            cells: [{ text: "$77" }, { text: "$90" }, { text: "$80" }],
          },
        ]}
      />
    </ChartCard>
  ),
};
