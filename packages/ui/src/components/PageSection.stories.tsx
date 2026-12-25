// Phone PageSection (design/v4/onboarding/phone-me.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";
import { PageSection } from "./PageSection";

const meta: Meta = {
  title: "Phone/PageSection",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36",
  },
};
export default meta;

const open = () => undefined;

export const OverACard: StoryObj = {
  render: () => (
    <PageSection title="Your account">
      <GroupCard>
        <ListRow title="Account" onPress={open} />
        <ListRow title="Notifications" onPress={open} />
      </GroupCard>
    </PageSection>
  ),
};
