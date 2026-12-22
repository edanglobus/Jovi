// Web BarList: links and plain rows, people with avatars, wide and narrow (Figma 303:1937).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { BarList } from "./BarList";
import { ChartCard } from "./ChartCard";

const lists = (
  <>
    <ChartCard title="By payment method" line="Cash was 61% of payments">
      <BarList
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
        rows={[
          {
            id: "dani",
            label: "Dani Reyes",
            line: "58 jobs",
            avatar: "Dani Reyes",
            value: "$49,382,715",
            size: 0.4,
          },
          {
            id: "long",
            label: "Maximiliano Fernandez-Montgomery de la Cruz",
            line: "30 jobs",
            avatar: "Maximiliano Fernandez",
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
