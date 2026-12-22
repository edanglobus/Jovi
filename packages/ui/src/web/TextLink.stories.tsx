// Web TextLink: a link and a small button (design v4 login 362:4799).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Web/TextLink",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
};
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex max-w-[400px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <TextLink href="#create">Create an account</TextLink>
      <TextLink onClick={() => undefined}>Forgot password?</TextLink>
    </div>
  ),
};
