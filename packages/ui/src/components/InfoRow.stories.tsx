// Phone InfoRow (design/v4/ux-review/phone-tech-job.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { InfoRow } from "./InfoRow";

const meta: Meta = {
  title: "Phone/InfoRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3130",
  },
};
export default meta;

export const InACard: StoryObj = {
  render: () => (
    <GroupCard title="Know before you go">
      <InfoRow
        icon="message"
        label="Note from the office"
        value={"Locked out, dog in the yard.\nCall first, the bell is broken and the gate sticks."}
      />
      <InfoRow icon="briefcase" label="Lock" value="Front door, deadbolt" />
      <InfoRow icon="wallet" label="Price told on the phone" value="$185.00" />
    </GroupCard>
  ),
};

const nothing = () => undefined;

/** A press copies the row (B772); the second one was just copied. */
export const ToCopy: StoryObj = {
  render: () => (
    <GroupCard
      title="Contact details"
      action={
        <Button variant="tertiary" size="sm" icon="copy">
          Copy all
        </Button>
      }
    >
      <InfoRow
        icon="map"
        label="Address"
        value="12 Oak St, Building 4, Austin, TX 78701"
        copy={{ spoken: "Copy the address", onPress: nothing, done: null }}
      />
      <InfoRow
        icon="phone"
        label="Phone"
        value="512-201-4410"
        copy={{ spoken: "Copy the phone number", onPress: nothing, done: "Copied" }}
      />
    </GroupCard>
  ),
};
