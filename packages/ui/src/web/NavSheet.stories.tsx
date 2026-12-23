// Web NavSheet: the sidebar over the page on a phone, open, and closed behind its button
// (keys.spec.ts).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { mark } from "../../testing/story-pictures";
import { Button } from "./Button";
import { Logo } from "./Logo";
import { NavItem } from "./NavItem";
import { NavSheet } from "./NavSheet";
import { Sidebar } from "./Sidebar";

const meta: Meta = { title: "Web/NavSheet" };
export default meta;

function Example({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <div className="h-[600px] bg-bg-page p-4 font-sans">
      <NavSheet
        label="Menu"
        defaultOpen={defaultOpen}
        trigger={<Button variant="secondary" icon="menu" aria-label="Open menu" />}
      >
        <Sidebar
          label="Main"
          top={<Logo label="Servlex" mark={mark.uri} />}
          bottom={<NavItem label="Settings" icon="settings" href="#settings" />}
        >
          <NavItem label="Today" icon="home" href="#today" />
          <NavItem label="Jobs" icon="list" href="#jobs" active />
        </Sidebar>
      </NavSheet>
    </div>
  );
}

export const Open: StoryObj = { tags: ["small-screen"], render: () => <Example defaultOpen /> };
export const FromATrigger: StoryObj = { tags: ["small-screen"], render: () => <Example /> };
