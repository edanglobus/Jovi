// Phone InputRow (design/v4/new-job-any-order/phone.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { GroupCard } from "./GroupCard";
import { InputRow } from "./InputRow";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Phone/InputRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=463-6589",
  },
};
export default meta;

export const InACard: StoryObj = {
  render: () => (
    <GroupCard>
      <InputRow
        icon="phone"
        label="Phone"
        defaultValue="202-555-0140"
        end={<TextLink>Change</TextLink>}
        ltr
      />
      <InputRow
        icon="user"
        label="Name"
        labelNote="4 past jobs, last $185"
        defaultValue="Maria Lopez"
      />
      <InputRow icon="map" label="Address" placeholder="Number and street" error="Required" />
    </GroupCard>
  ),
};
