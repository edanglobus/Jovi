// Web Textarea: empty, error, sending (design/v4/v0-release/web-help.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Textarea } from "./Textarea";

const meta: Meta = {
  title: "Web/Textarea",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=308-2541",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex max-w-[360px] flex-col gap-5 bg-bg-page p-6 font-sans">
      <Textarea label="Send feedback" placeholder="Tell us what to fix or add…" />
      <Textarea
        label="Send feedback"
        defaultValue="The map is slow"
        error="Too long. Cut 12 characters."
      />
      <Textarea label="Send feedback" defaultValue="The map is slow" disabled />
    </div>
  ),
};
