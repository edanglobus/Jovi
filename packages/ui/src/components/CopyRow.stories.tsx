// Phone CopyRow (B772): the second one was just copied.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { CopyRow } from "./CopyRow";
import { GroupCard } from "./GroupCard";

const meta: Meta = { title: "Phone/CopyRow" };
export default meta;

const nothing = () => undefined;

export const InACard: StoryObj = {
  render: () => (
    <GroupCard
      title="Contact details"
      action={
        <Button variant="tertiary" size="sm" icon="copy">
          Copy all
        </Button>
      }
    >
      <CopyRow
        icon="map"
        label="Address"
        value="12 Oak St, Building 4, Austin, TX 78701"
        spoken="Copy the address"
        onPress={nothing}
        done={null}
      />
      <CopyRow
        icon="phone"
        label="Phone"
        value="512-201-4410"
        spoken="Copy the phone number"
        onPress={nothing}
        done="Copied"
      />
    </GroupCard>
  ),
};
