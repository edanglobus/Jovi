// Web CodeInput: half typed, and wrong (design v4 login 362:4799).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { CodeInput } from "./CodeInput";

const meta: Meta = {
  title: "Web/CodeInput",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex max-w-[400px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <CodeInput label="Code" length={6} value="4821" onChange={() => undefined} />
      <CodeInput
        label="Wrong code"
        length={6}
        value=""
        onChange={() => undefined}
        error="That code didn't work."
      />
    </div>
  ),
};
