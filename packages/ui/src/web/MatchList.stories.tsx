// Web MatchList: customers under the typed phone, with more than fit (design/v4/new-job-any-order).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { MatchList } from "./MatchList";

const meta: Meta = { title: "Web/MatchList" };
export default meta;

export const Customers: StoryObj = {
  render: () => (
    <div className="w-[512px] bg-bg-surface p-6 font-sans">
      <MatchList
        label="Customers"
        items={[
          { id: "maria", title: "Maria Lopez", line: "202-555-0140 · 4 jobs" },
          { id: "sam", title: "Sam Reed", line: "202-555-0141" },
        ]}
        onPick={() => undefined}
        more="2 more. Keep typing to find them."
      />
    </div>
  ),
};
