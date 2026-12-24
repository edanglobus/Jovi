// Web BarList: links and plain rows, wide and narrow (Figma 303:1937).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";

const lists = (
  <>
    <ChartCard title="By payment method" line="Cash was 61% of payments">
      <BarList
        top="cash"
        rows={[
          {
            id: "cash",
            label: "Cash · 61%",
            value: "$11,240",
            size: 1,
            href: "#cash",
            name: "Open Cash jobs, November 2026",
          },
          { id: "card", label: "Card · 24%", value: "$4,420", size: 0.39 },
          { id: "none", label: "Not set · 0%", value: "$0", size: 0 },
        ]}
      />
    </ChartCard>
    <ChartCard title="By technician" line="Revenue from jobs each tech closed">
      <BarList
        top="long"
        rows={[
          {
            id: "dani",
            label: "Dani Reyes",
            line: "58 jobs",
            value: "$49,382,715",
            size: 0.4,
          },
          {
            id: "long",
            label: "Maximiliano Fernandez-Montgomery de la Cruz",
            line: "30 jobs",
            value: "$123,456,789",
            size: 1,
          },
        ]}
      />
    </ChartCard>
  </>
);

const meta: Meta = {
  title: "Web/BarList",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1937",
  },
};
export default meta;

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      {lists}
      <div className="flex w-[300px] flex-col gap-6">{lists}</div>
    </div>
  ),
};

/** A named row that is not the longest, no bars, lines below, and rows with a tone (Figma 375:5730). */
export const TopAndPlain: StoryObj = {
  render: () => (
    <div className="flex w-[360px] flex-col gap-6 bg-bg-page p-6 font-sans">
      <ChartCard topic="What you kept, by area" title="Austin earns you the most, $4,932">
        <BarList
          top="austin"
          rows={[
            {
              id: "austin",
              label: "Austin",
              line: "40 jobs, $123 each",
              value: "$4,932",
              size: 0.9,
            },
            { id: "none", label: "No area", line: "44 jobs, $124 each", value: "$5,480", size: 1 },
          ]}
        />
      </ChartCard>
      <ChartCard topic="What got away" title="5 jobs canceled, about $1,125">
        <BarList
          lineBelow
          rows={[
            { id: "else", label: "Customer found someone else", line: "3 jobs", value: "$595" },
            { id: "customer", label: "Customer canceled", line: "2 jobs", value: "$530" },
          ]}
        />
      </ChartCard>
      <ChartCard topic="Unpaid" title="$1,240 is waiting, $420 for over a month">
        <BarList
          rows={[
            { id: "week", label: "Up to 7 days", line: "2", value: "$425", tone: "light" },
            { id: "month", label: "8 to 30 days", line: "1", value: "$395", tone: "solid" },
            { id: "older", label: "Over 30 days", line: "1", value: "$420", tone: "late" },
          ]}
        />
      </ChartCard>
    </div>
  ),
};
