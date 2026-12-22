// Web Checkbox: off, on, focus, disabled, hidden label (Figma 287:36).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Checkbox } from "./Checkbox";

const meta: Meta = {
  title: "Web/Checkbox",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex flex-col items-start gap-3 bg-bg-page p-6 font-sans">
      <Checkbox label="Send the receipt by text" />
      <Checkbox label="Send the receipt by email" defaultChecked />
      <Checkbox label="Disabled, off" disabled />
      <Checkbox label="Disabled, on" disabled defaultChecked />
      <div className="flex items-center gap-2 rounded-card bg-bg-surface p-3 font-sans">
        <Checkbox label="Select all rows" hideLabel />
        <Checkbox label="Select row 1" hideLabel defaultChecked />
        <span className="font-sans text-caption text-text-tertiary">
          hidden labels (table rows)
        </span>
      </div>
    </div>
  ),
};
