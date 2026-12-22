// Web FilterChips: with chips, with none, and narrow (Figma 321:2513, design/v4/jobs-table.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { FilterChips } from "./FilterChips";

const meta: Meta = {
  title: "Web/FilterChips",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=321-2513",
  },
};
export default meta;

const chips = (...labels: string[]) =>
  labels.map((label) => ({
    id: label,
    label,
    removeLabel: `Remove ${label}`,
    onRemove: () => undefined,
  }));
const clear = { label: "Clear all", onClear: () => undefined };

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <FilterChips note="Showing 8 of 128 jobs" chips={chips("Last 7 days")} clear={clear} />
      <FilterChips note="Showing 128 of 128 jobs" chips={[]} />
      <div className="w-[270px]">
        <FilterChips
          note="Showing 2 of 128 jobs"
          chips={chips("This month", "Dani Reyes", "Alexandra Montgomery-Williams of Lakeshore")}
          clear={clear}
        />
      </div>
    </div>
  ),
};
