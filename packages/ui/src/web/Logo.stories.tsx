// Web Logo: the brand square and the word, open and collapsed.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { mark } from "../../testing/story-pictures";
import { Logo } from "./Logo";

const meta: Meta = {
  title: "Web/Logo",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1709",
  },
};
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex w-60 items-center gap-6 bg-bg-surface p-6 font-sans">
      <Logo label="Servlex" mark={mark.uri} />
      <Logo label="Servlex" mark={mark.uri} collapsed />
    </div>
  ),
};
