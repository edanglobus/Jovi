// Web SidebarCard: the business card (bordered) and the user footer (plain).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { SidebarCard } from "./SidebarCard";

const meta: Meta = {
  title: "Web/SidebarCard",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1709",
  },
};
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex w-60 flex-col gap-4 bg-bg-surface p-6 font-sans">
      <SidebarCard name="Rossi Locksmith" detail="Owner" bordered />
      <SidebarCard name="dana" detail="dana@rossi.test" />
      <SidebarCard name="dana@rossi.test" />
    </div>
  ),
};
