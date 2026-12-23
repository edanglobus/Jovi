// Web ChartCard: a chart with a line and a button, and a plain one (Ledger cards, Figma 303:1937).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { BarList } from "./BarList";
import { Button } from "./Button";
import { ChartCard } from "./ChartCard";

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
        <BarList
          top="6"
          rows={[
            { id: "5", label: "Fri", line: "7 jobs", value: "$2,980", size: 0.7 },
            { id: "6", label: "Sat", line: "9 jobs", value: "$4,210", size: 1 },
            { id: "0", label: "Sun", line: "2 jobs", value: "$1,000", size: 0.24 },
          ]}
        />
      </ChartCard>
      <ChartCard title="By lead source">
        <BarList rows={[{ id: "google", label: "Google", value: "$6,980", size: 1 }]} />
      </ChartCard>
    </div>
  ),
};
