// Phone MonthGrid: a running month, darker for more (design/v4/insights/phone-my-month.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { MonthGrid } from "./MonthGrid";

const meta: Meta = { title: "Phone/MonthGrid" };
export default meta;

const noop = () => undefined;
const TODAY = 22;
/** Dollars of day 1 to 22; null: no job that day. */
// biome-ignore format: a week per line
const PAID = [
  118, 71, 80, 56, 128,
  null, 215, 77, 253, null, 60, 198,
  null, 110, 64, 133, 65, 257, 161,
  null, 132, null,
];

export const December: StoryObj = {
  render: () => (
    <ChartCard topic="Your days" title="Friday, December 18, was your best day">
      <MonthGrid
        weekdays={["S", "M", "T", "W", "T", "F", "S"]}
        startsOn={2}
        top={18}
        days={Array.from({ length: 31 }, (_, index) => {
          const day = index + 1;
          const paid = PAID[index] ?? null;
          return {
            day,
            amount: paid === null ? null : `$${paid}`,
            title: paid === null ? `December ${day}` : `December ${day}: $${paid}`,
            size: (paid ?? 0) / 257,
            isToday: day === TODAY,
            ...(day <= TODAY && { onPress: noop }),
          };
        })}
      />
    </ChartCard>
  ),
};
