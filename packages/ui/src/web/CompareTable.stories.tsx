// Web CompareTable: two months of a business, wide and on a phone.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { CompareTable, type CompareTableProps } from "./CompareTable";

const meta: Meta = { title: "Web/CompareTable" };
export default meta;

const MONTHS: CompareTableProps = {
  label: "November 2026 vs 2025",
  columns: [
    { id: "a", title: "November 2026", line: "This year" },
    { id: "b", title: "November 2025", line: "Last year" },
    { id: "difference", title: "Difference" },
  ],
  rows: [
    {
      id: "charged",
      label: "Charged",
      cells: [{ text: "$18,420" }, { text: "$12,950" }, { text: "+42%", tone: "good" }],
    },
    { id: "jobs", label: "Jobs", cells: [{ text: "142" }, { text: "142" }, { text: "Same" }] },
    {
      id: "canceled",
      label: "Canceled",
      cells: [{ text: "5.9%" }, { text: "4.2%" }, { text: "+1.7 pt", tone: "bad" }],
    },
  ],
};

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <CompareTable {...MONTHS} />
      <div className="w-[342px]">
        <CompareTable {...MONTHS} note="No jobs in November 2025." />
      </div>
    </div>
  ),
};
