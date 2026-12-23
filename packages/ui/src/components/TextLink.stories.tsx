// Phone TextLink (design/v4/login/phone-log-in.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Phone/TextLink",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-6067",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.xl, padding: space.lg, alignItems: "flex-start" }}>
      <TextLink role="link">Forgot password?</TextLink>
      <TextLink>Send a new code</TextLink>
    </View>
  ),
};

export const Danger: StoryObj = {
  render: () => (
    <View style={{ padding: space.lg, alignItems: "center" }}>
      <TextLink tone="danger">Cancel invite</TextLink>
    </View>
  ),
};
