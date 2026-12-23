// Web PeriodPicker: the newest month (nothing later), and one between (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PeriodPicker } from "./PeriodPicker";

const nothing = () => undefined;

const meta: Meta = {
  title: "Web/PeriodPicker",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

export const Months: StoryObj = {
  render: () => (
    <div className="flex flex-col items-start gap-4 bg-bg-page p-6 font-sans">
      <PeriodPicker
        label="Month"
        value="December 2026"
        items={[]}
        back={{ label: "Earlier month", onPress: nothing }}
        forward={{ label: "Later month" }}
      />
      <PeriodPicker
        label="Month"
        value="May 2026"
        items={[]}
        back={{ label: "Earlier month", onPress: nothing }}
        forward={{ label: "Later month", onPress: nothing }}
      />
    </div>
  ),
};
