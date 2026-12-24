// Phone GroupCard: with and without a title, action and note (design/v4/ux-review/phone-owner-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";

const meta: Meta = {
  title: "Phone/GroupCard",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3648",
  },
};
export default meta;

const noop = () => undefined;

/** The band's count (design/v4/calendar-customers/phone-jobs.png). */
export const WithCount: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=405-7184",
  },
  render: () => (
    <GroupCard title="Needs you" count="3">
      <ListRow title="Kevin Brooks, Car key" line="No tech yet" tone="warning" />
    </GroupCard>
  ),
};

export const Kinds: StoryObj = {
  render: () => (
    <View style={{ gap: space.lg }}>
      <GroupCard title="Needs you">
        <ListRow title="Kevin Brooks" line="Car key" />
        <ListRow title="James Carter" line="Rekey" />
        <ListRow title="Linda Park" line="Smart lock" />
      </GroupCard>
      <GroupCard>
        <ListRow title="Dani" />
        <ListRow title="Mike" />
      </GroupCard>
      <GroupCard
        title="Later today"
        action={
          <Button size="sm" variant="tertiary" onPress={noop}>
            See all
          </Button>
        }
        note="Two more tomorrow"
      >
        <ListRow title="Sarah Miller" line="1:30 PM" />
      </GroupCard>
      <GroupCard title="Not closed" note="Every job is closed" />
    </View>
  ),
};

/** A day and what it paid (design/v4/insights/phone-my-week.png). */
export const WithAmount: StoryObj = {
  render: () => (
    <GroupCard title="Saturday 19" amount="$161.00">
      <ListRow title="Car key" line="$260.00 less $55.00 parts, your 35%" amount="$71.75" />
      <ListRow title="Lockout" line="$135.00, your 35%" amount="$47.25" />
    </GroupCard>
  ),
};
