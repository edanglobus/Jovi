// Phone ChoicePair (design/v4/new-job-any-order/phone.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChoicePair } from "./ChoicePair";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";

const meta: Meta = {
  title: "Phone/ChoicePair",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=463-6589",
  },
};
export default meta;

export const UnderTechs: StoryObj = {
  render: () => (
    <GroupCard title="Who gets it" count="First to accept takes it">
      <ListRow
        icon="users"
        title="Everyone free"
        line="Mike and Dani"
        checked
        onPress={() => undefined}
      />
      <ListRow
        avatar="Mike Tan"
        title="Mike Tan"
        line="Free"
        checked={false}
        onPress={() => undefined}
      />
      <ListRow
        avatar="Bo Lind"
        title="Bo Lind"
        line="On a job now"
        tone="warning"
        checked={false}
        onPress={() => undefined}
      />
      <ChoicePair
        label="Or"
        choices={[
          { value: "self", label: "I'll do it", picked: false },
          { value: "none", label: "Decide later", picked: false },
        ]}
        onPick={() => undefined}
      />
    </GroupCard>
  ),
};
