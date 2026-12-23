// Phone ListRow: tones, starts and ends, and a long title at 320 (design/v4/ux-review/phone-owner-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";

const meta: Meta = {
  title: "Phone/ListRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3648",
  },
};
export default meta;

const noop = () => undefined;
const assign = (
  <Button size="sm" variant="secondary" onPress={noop}>
    Assign
  </Button>
);

export const Kinds: StoryObj = {
  render: () => (
    <GroupCard>
      <ListRow title="2 jobs not closed" line="From yesterday" onPress={noop} />
      <ListRow title="Kevin Brooks" line="No tech yet" tone="warning" end={assign} onPress={noop} />
      <ListRow title="James Carter" line="41 min late" tone="error" amount="$180.00" />
      <ListRow avatar="Dana Rosen" title="Dana Rosen" line="On the way" onPress={noop} />
      <ListRow icon="settings" title="Settings" onPress={noop} />
      <ListRow title="Linda Park" end={<Badge tone="success">Done</Badge>} />
    </GroupCard>
  ),
};

export const OnePick: StoryObj = {
  render: () => (
    <GroupCard role="radiogroup" aria-label="Pick a tech">
      <ListRow avatar="Mike Tan" title="Mike Tan" line="Free" picked onPress={noop} />
      <ListRow
        avatar="Dana Rosen"
        title="Dana Rosen"
        line="Free until 5:15 PM"
        picked={false}
        onPress={noop}
      />
      <ListRow avatar="Bo Lind" title="Bo Lind" line="On a job now" picked={false} onPress={noop} />
    </GroupCard>
  ),
};

export const Narrow: StoryObj = {
  render: () => (
    <View style={{ width: 320, gap: space.lg }}>
      <GroupCard>
        <ListRow
          title="Sarah Miller, smart lock install and rekey"
          amount="$1,240.00"
          end={assign}
        />
      </GroupCard>
    </View>
  ),
};

export const Off: StoryObj = {
  render: () => (
    <GroupCard>
      <ListRow icon="message" title="Send as a text" disabled onPress={noop} />
      <ListRow icon="mail" title="Send by email" disabled onPress={noop} />
    </GroupCard>
  ),
};

/** A day before the title (design/v4/insights/phone-my-month.png). */
export const WithDate: StoryObj = {
  render: () => (
    <GroupCard>
      <ListRow
        date={{ weekday: "Fri", day: "25", title: "Friday, December 25" }}
        title="You owe $310.00"
        line="Settle up with Bright Home"
        onPress={noop}
      />
    </GroupCard>
  ),
};
