// Web Input: label, hidden label with icon, focus, error, disabled (Figma 287:36).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Input } from "./Input";

const meta: Meta = {
  title: "Web/Input",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex max-w-[360px] flex-col gap-5 bg-bg-page p-6 font-sans">
      <Input
        type="search"
        label="Search"
        hideLabel
        icon="search"
        placeholder="Search jobs, customers, phone"
      />
      <Input
        type="search"
        label="Search (focus)"
        hideLabel
        icon="search"
        placeholder="Search jobs, customers, phone"
        autoFocus
      />
      <Input label="Customer name" placeholder="Dana Rosen" />
      <Input label="Phone" defaultValue="(555) 010-2030" />
      <Input label="Amount" defaultValue="12x" error="Enter a number" />
      <Input label="Business ID" defaultValue="JV-2041" disabled />
    </div>
  ),
};
