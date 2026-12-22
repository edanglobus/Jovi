// Web Sidebar: the owner web's sidebar with logo, business card, items, Settings and the user
// (design/v4/screens-ledger.png, Jobs 303:1709).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { mark } from "../../testing/story-pictures";
import { Logo } from "./Logo";
import { NavItem } from "./NavItem";
import { Sidebar } from "./Sidebar";
import { SidebarCard } from "./SidebarCard";

const meta: Meta = {
  title: "Web/Sidebar",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1709",
  },
};
export default meta;

const ITEMS = [
  { label: "Today", icon: "home", href: "#today" },
  { label: "Calendar", icon: "calendar", href: "#calendar" },
  { label: "Jobs", icon: "list", href: "#jobs" },
  { label: "Money", icon: "wallet", href: "#money" },
  { label: "Insights", icon: "chart", href: "#insights" },
  { label: "Customers", icon: "users", href: "#customers" },
  { label: "Team", icon: "user", href: "#team" },
] as const;

function Example({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Sidebar
      label="Main"
      collapsed={collapsed}
      top={
        <>
          <Logo label="Servlex" mark={mark.uri} collapsed={collapsed} />
          <SidebarCard name="Rossi Locksmith" detail="Owner" bordered collapsed={collapsed} />
        </>
      }
      bottom={
        <>
          <NavItem label="Settings" icon="settings" href="#settings" collapsed={collapsed} />
          <SidebarCard name="dana" detail="dana@rossi.test" collapsed={collapsed} />
        </>
      }
    >
      {ITEMS.map((item) => (
        <NavItem key={item.label} {...item} active={item.label === "Jobs"} collapsed={collapsed} />
      ))}
    </Sidebar>
  );
}

export const OpenAndCollapsed: StoryObj = {
  render: () => (
    <div className="flex h-[640px] gap-6 overflow-hidden bg-bg-page font-sans">
      <Example />
      <Example collapsed />
    </div>
  ),
};
