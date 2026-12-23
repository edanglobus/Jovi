// Web HeadlinePanel: big words over a picture on yellow (design v4, log in).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { figure } from "../../testing/story-pictures";
import { HeadlinePanel } from "./HeadlinePanel";

const meta: Meta = {
  title: "Web/HeadlinePanel",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=412-39",
  },
};
export default meta;

export const Panel: StoryObj = {
  render: () => (
    <div className="flex h-[720px] max-w-[748px] bg-bg-surface p-3">
      <HeadlinePanel title={"You do the job.\nI do the math."}>
        <img src={figure.uri} alt="" width={620} height={620} />
      </HeadlinePanel>
    </div>
  ),
};
