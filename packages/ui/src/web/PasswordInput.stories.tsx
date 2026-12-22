// Web PasswordInput: hint, link across the label, error (design v4 login 362:4799).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PasswordInput } from "./PasswordInput";
import { TextLink } from "./TextLink";

const words = { showLabel: "Show", hideLabel: "Hide" };

const meta: Meta = {
  title: "Web/PasswordInput",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex max-w-[400px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <PasswordInput
        {...words}
        label="Password"
        size="lg"
        defaultValue="sample-text"
        labelEnd={<TextLink href="#forgot">Forgot password?</TextLink>}
      />
      <PasswordInput {...words} label="New password" size="lg" hint="At least 10 characters." />
      <PasswordInput {...words} label="Password again" size="lg" error="That didn't work." />
    </div>
  ),
};
