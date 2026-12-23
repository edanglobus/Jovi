// Web Select: a picked option, a hint, an error, off.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Select } from "./Select";

const meta: Meta = { title: "Web/Select" };
export default meta;

const options = ["1 h", "1 h 30 min", "2 h", "Other"].map((label) => ({ value: label, label }));

export const States: StoryObj = {
  render: () => (
    <div className="flex w-[320px] flex-col gap-5 bg-bg-surface p-6 font-sans">
      <Select label="Length" options={options} />
      <Select label="With a hint" options={options} hint="From the job type" />
      <Select label="With a problem" options={options} error="Pick a length" />
      <Select label="Off" options={options} disabled />
    </div>
  ),
};
