// Web ProgressBar: none, some and all done (Figma 308:3031, design/v4/v0-release/web-today-get-started.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ProgressBar } from "./ProgressBar";

const meta: Meta = {
  title: "Web/ProgressBar",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=308-3031",
  },
};
export default meta;

export const Values: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-surface p-6 font-sans">
      <ProgressBar label="Nothing done" value={0} max={5} />
      <ProgressBar label="Get started" value={2} max={5} />
      <ProgressBar label="All done" value={5} max={5} />
    </div>
  ),
};
