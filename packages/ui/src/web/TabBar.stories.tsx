// Web TabBar: a phone's browser in the new look (design/v4/servlex-look 19).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { TabBar, TabBarButton, TabBarLink } from "./TabBar";

const meta: Meta = {
  title: "Web/TabBar",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=481-36" },
};
export default meta;

export const Owner: StoryObj = {
  render: () => (
    // A transform holds what is fixed inside the story.
    <div className="relative h-32 w-[390px] bg-bg-page" style={{ transform: "translateZ(0)" }}>
      <TabBar label="Pages" action={{ label: "New job", onPress: () => undefined }}>
        <TabBarLink icon="home" label="Today" href="#today" isActive />
        <TabBarLink icon="briefcase" label="Jobs" href="#jobs" isActive={false} />
        <TabBarLink icon="wallet" label="Money" href="#money" isActive={false} />
        <TabBarButton icon="menu" label="More" isActive={false} />
      </TabBar>
    </div>
  ),
};
