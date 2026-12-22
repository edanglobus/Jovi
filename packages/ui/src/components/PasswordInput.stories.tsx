// Phone PasswordInput (design/v4/login/phone-log-in.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { PasswordInput } from "./PasswordInput";

const meta: Meta = {
  title: "Phone/PasswordInput",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-6067",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.xl, padding: space.lg, alignItems: "stretch" }}>
      <PasswordInput label="Password" showLabel="Show" hideLabel="Hide" defaultValue="secret" />
      <PasswordInput
        label="New password"
        hint="At least 10 characters."
        showLabel="Show"
        hideLabel="Hide"
      />
      <PasswordInput
        label="Password"
        error="Enter your password."
        showLabel="Show"
        hideLabel="Hide"
      />
    </View>
  ),
};
