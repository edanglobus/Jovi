// Phone EmptyRow and OutlineRows in a GroupCard: no jobs yet, no balances yet (design/v4/empty-states).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Image, View } from "react-native";
import { peek } from "../../testing/story-pictures";
import { Button } from "./Button";
import { EmptyRow } from "./EmptyRow";
import { GroupCard } from "./GroupCard";
import { OutlineRows } from "./OutlineRows";

const meta: Meta = {
  title: "Phone/EmptyRow",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi" },
};
export default meta;

export const InCards: StoryObj = {
  render: () => (
    <View className="gap-6 bg-bg-page p-4" style={{ width: 393 }}>
      <GroupCard title="Today">
        <EmptyRow title="Your first job goes here" body="Add it when a customer calls.">
          <Button icon="plus">New job</Button>
        </EmptyRow>
        <OutlineRows
          picture={<Image source={peek} style={{ width: 180, height: 180 }} />}
          words="Quiet. Too quiet."
        />
      </GroupCard>
      <GroupCard title="Settle up">
        <EmptyRow
          icon="wallet"
          title="Each tech's balance shows here"
          body="When a tech closes a job, you see who owes whom."
        />
        <OutlineRows rows={2} avatar />
      </GroupCard>
    </View>
  ),
};
