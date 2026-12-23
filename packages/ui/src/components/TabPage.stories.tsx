// Phone TabPage (design/v4/ux-review/phone-owner-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { mark } from "../../testing/story-pictures";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";
import { Logo } from "./Logo";
import { TabPage } from "./TabPage";

const meta: Meta = {
  title: "Phone/TabPage",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36",
  },
};
export default meta;

const FULL = { height: "100vh" as unknown as number };

export const Full: StoryObj = {
  render: () => (
    <View style={FULL}>
      <TabPage
        title="Today"
        subtitle="4 jobs · $895 booked"
        topInset={59}
        start={<Logo label="Servlex" mark={mark} collapsed />}
        end={
          <Button variant="secondary" size="sm">
            Saved sets
          </Button>
        }
      >
        <GroupCard title="Later today">
          <ListRow title="Linda Park · Smart lock install" line="1:30 PM · Carlos" />
          <ListRow title="Grace Kim · Lock change" line="3:00 PM · Mike" />
        </GroupCard>
      </TabPage>
    </View>
  ),
};

const noop = () => undefined;

/** design/v4/invite-tech/phone-team.png */
export const WithBack: StoryObj = {
  render: () => (
    <View style={FULL}>
      <TabPage
        title="Team"
        subtitle="Bright Home Services · 3 techs"
        topInset={59}
        back={{ label: "Me", onPress: noop }}
        end={<Button size="md">Invite</Button>}
      >
        <GroupCard>
          <ListRow avatar="Dani Reyes" title="Dani Reyes" line="(512) 555-0142" amount="35%" />
        </GroupCard>
      </TabPage>
    </View>
  ),
};
