// Web Textarea: resting with a hint, filled, and with an error (Figma 309:2705).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Textarea } from "./Textarea";

const meta: Meta = {
  title: "Web/Textarea",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=309-2705",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex w-[320px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <Textarea label="Note to customer" hint="The customer sees this" />
      <Textarea
        label="Note to customer"
        defaultValue="Price good for 30 days. Old parts taken away at no charge."
      />
      <Textarea label="Note to customer" defaultValue="Too long" error="At most 1000 letters" />
    </div>
  ),
};
