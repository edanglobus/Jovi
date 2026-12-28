// Phone TabPage (design/v4/ux-review/phone-owner-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ScrollView, View } from "react-native";
import { mark } from "../../testing/story-pictures";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";
import { Logo } from "./Logo";
import { TabPage } from "./TabPage";
import { TopFade } from "./TopFade";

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

/** A company's whole name is smaller, so the page under it still shows. */
export const LongTitle: StoryObj = {
  render: () => (
    <View style={FULL}>
      <TabPage title="Meadowbrook Property Management, Alexandra Papadopoulos" topInset={59}>
        <GroupCard title="Jobs">
          <ListRow title="Lock change" line="Today, Mike" />
        </GroupCard>
      </TabPage>
    </View>
  ),
};

/** A tab over a background: the button at the row's end, the content over the picture. */
export const WithBackground: StoryObj = {
  render: () => (
    <View style={FULL}>
      <TabPage
        title="Today"
        subtitle="4 jobs"
        topInset={59}
        start={<Logo label="Servlex" mark={mark} collapsed />}
        end={
          <Button variant="secondary" size="sm">
            Bell
          </Button>
        }
        background={{
          top: "#9CC3FF",
          picture: <TopFade from="#9CC3FF" to="#DCE9FF" height="100%" />,
        }}
      >
        {({ title, onScroll }) => (
          <ScrollView
            testID="scroll"
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentContainerStyle={{ gap: 16, paddingHorizontal: 16 }}
          >
            {title}
            {["Now", "Later today", "Tomorrow", "Done today"].map((group) => (
              <GroupCard key={group} title={group}>
                <ListRow title="Grace Kim · Lock change" line="3:00 PM · Mike" />
                <ListRow title="Linda Park · Rekey" line="4:30 PM · Carlos" />
                <ListRow title="Owen Clark · House lockout" line="6:00 PM · Mike" />
              </GroupCard>
            ))}
          </ScrollView>
        )}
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
          <ListRow avatar="Dani Reyes" title="Dani Reyes" line="512-555-0142" amount="35%" />
        </GroupCard>
      </TabPage>
    </View>
  ),
};

/** design/v4/insights/phone-one-tech.png, with a long name: the button goes under it. */
export const Person: StoryObj = {
  render: () => (
    <View style={FULL}>
      <TabPage
        title="Alexander Montgomery"
        subtitle="December, 35% share"
        topInset={59}
        back={{ label: "Insights", onPress: noop }}
        start={<Avatar name="Alexander Montgomery" />}
        end={
          <Button variant="secondary" size="sm" icon="phone">
            Call
          </Button>
        }
      >
        {null}
      </TabPage>
    </View>
  ),
};

/** design/v4/onboarding/phone-setup-1-trade.png */
export const WithSteps: StoryObj = {
  render: () => (
    <View style={FULL}>
      <TabPage
        title="What kind of work do you do?"
        subtitle="We start your job list from this. Edit it any time."
        topInset={59}
        back={{ label: "Back", onPress: noop }}
        steps={{ label: "Step 1 of 2", value: 1, max: 2 }}
      >
        <GroupCard role="radiogroup" aria-label="What kind of work do you do?">
          <ListRow icon="key" title="Locksmith" picked={false} onPress={noop} />
          <ListRow icon="droplets" title="Plumbing" picked onPress={noop} />
          <ListRow icon="zap" title="Electrical" picked={false} onPress={noop} />
        </GroupCard>
        <GroupCard title="On a receipt">
          <ListRow avatar="Key Pro" title="Key Pro" line="512-555-0142" />
          <ListRow title="Job" value="Leak repair" />
        </GroupCard>
      </TabPage>
    </View>
  ),
};
