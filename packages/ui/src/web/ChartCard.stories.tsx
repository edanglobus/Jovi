// Web ChartCard: a chart with a line and a button, and a plain one (Ledger cards, Figma 303:1937).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { BarList } from "./BarList";
import { Button } from "./Button";
import { ChartCard } from "./ChartCard";
import { ColumnChart } from "./ColumnChart";

const meta: Meta = {
  title: "Web/ChartCard",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1937",
  },
};
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex max-w-[480px] flex-col gap-6 bg-bg-page p-6 font-sans">
      <ChartCard
        title="By weekday"
        line="Saturday paid the most"
        action={
          <Button variant="secondary" size="sm" icon="download">
            Export
          </Button>
        }
      >
        <ColumnChart
          columns={[
            { id: "5", label: "Fri", title: "Fri · $2,980 · 7 jobs", size: 0.7, top: false },
            { id: "6", label: "Sat", title: "Sat · $4,210 · 9 jobs", size: 1, top: true },
            { id: "0", label: "Sun", title: "Sun · $1,000 · 2 jobs", size: 0.24, top: false },
          ]}
        />
      </ChartCard>
      <ChartCard title="By lead source">
        <BarList rows={[{ id: "google", label: "Google", value: "$6,980", size: 1 }]} />
      </ChartCard>
    </div>
  ),
};
