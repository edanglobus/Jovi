// Phone Input: empty, error, disabled, search (design/v4/ux-review/phone-new-job.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Input } from "./Input";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Phone/Input",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.lg }}>
      <Input label="Client name" placeholder="Full name" />
      <Input label="Phone" defaultValue="512" error="Enter a phone number" />
      <Input label="Address" defaultValue="12 Oak St, Austin" disabled />
      <Input
        label="Mobile"
        defaultValue="(512) 201-4410"
        hint="Sarah Miller · 3 past jobs, last $180"
        hintEnd={<TextLink>Change name</TextLink>}
      />
      <Input label="Search jobs" hideLabel icon="search" placeholder="Search jobs" />
      <Input label="Send feedback" multiline placeholder="Tell us what to fix or add…" />
    </View>
  ),
};
