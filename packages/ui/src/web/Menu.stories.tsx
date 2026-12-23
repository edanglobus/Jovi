// Web Menu: a row's actions (design v4 Jobs table), closed and open.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { Menu, type MenuItem } from "./Menu";

const meta: Meta = {
  title: "Web/Menu",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1709",
  },
};
export default meta;

const ITEMS: MenuItem[] = [
  { label: "Open job", onSelect: () => undefined },
  { label: "Assign a tech", onSelect: () => undefined, icon: "user" },
  { label: "Refund", onSelect: () => undefined, disabled: true },
  { label: "Cancel job", onSelect: () => undefined, destructive: true },
];

export const RowActions: StoryObj = {
  render: () => (
    <div className="flex h-[300px] items-start justify-end bg-bg-page p-6 font-sans">
      <Menu label="Job actions" items={ITEMS} />
    </div>
  ),
};

const PICK: MenuItem[] = [
  { label: "November 2026", onSelect: () => undefined, checked: true },
  { label: "October 2026", onSelect: () => undefined, checked: false },
  { label: "September 2026", onSelect: () => undefined, checked: false },
];

export const PickOne: StoryObj = {
  render: () => (
    <div className="flex h-[220px] items-start bg-bg-page p-6 font-sans">
      <Menu
        label="Month"
        items={PICK}
        align="start"
        trigger={
          <Button variant="secondary" icon="calendar">
            November 2026
          </Button>
        }
        defaultOpen
      />
    </div>
  ),
};

export const Open: StoryObj = {
  render: () => (
    <div className="flex h-[300px] items-start justify-end bg-bg-page p-6 font-sans">
      <Menu label="Job actions" items={ITEMS} defaultOpen />
    </div>
  ),
};
