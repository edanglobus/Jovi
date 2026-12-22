// Web NavItem: idle, active and collapsed (Figma 287:36, Nav item).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { NavItem } from "./NavItem";

const meta: Meta = {
  title: "Web/NavItem",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex gap-6 bg-bg-page p-6 font-sans">
      <div className="flex w-60 flex-col gap-0.5 bg-bg-surface p-3">
        <NavItem label="Today" icon="home" href="#today" />
        <NavItem label="Jobs" icon="list" href="#jobs" active />
        <NavItem label="Money" icon="wallet" href="#money" />
      </div>
      <div className="flex w-18 flex-col gap-0.5 bg-bg-surface p-3">
        <NavItem label="Today" icon="home" href="#today" collapsed />
        <NavItem label="Jobs" icon="list" href="#jobs" active collapsed />
        <NavItem label="Money" icon="wallet" href="#money" collapsed />
      </div>
    </div>
  ),
};
