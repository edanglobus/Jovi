// Phone RowButton (B1025, design/v4/servlex-look 75).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";
import { RowButton } from "./RowButton";

const meta: Meta = { title: "Phone/RowButton" };
export default meta;

const stay = () => undefined;

export const States: StoryObj = {
  render: () => (
    <GroupCard>
      <ListRow title="Dana Fox" end={<RowButton onPress={stay}>Change</RowButton>} />
      <ListRow
        title="Parts"
        end={
          <RowButton icon="plus" onPress={stay}>
            Add
          </RowButton>
        }
      />
      <ListRow
        title="Tax"
        end={
          <RowButton icon="check" disabled onPress={stay}>
            Done
          </RowButton>
        }
      />
    </GroupCard>
  ),
};
