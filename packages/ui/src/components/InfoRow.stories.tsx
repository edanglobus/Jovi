// Phone InfoRow (design/v4/ux-review/phone-tech-job.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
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
