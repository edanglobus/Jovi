// Phone Checkbox: off, on, mixed, disabled, no label shown.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Checkbox } from "./Checkbox";

const meta: Meta = {
  title: "Phone/Checkbox",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.xs, alignItems: "flex-start" }}>
      <Checkbox label="Paid in cash" />
      <Checkbox label="Paid by card" defaultChecked />
      <Checkbox label="All jobs" indeterminate />
      <Checkbox label="Not yours to change" defaultChecked disabled />
      <Checkbox label="Select job" hideLabel />
    </View>
  ),
};
