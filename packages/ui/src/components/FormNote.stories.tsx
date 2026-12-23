// Phone FormNote (design/v4/login/phone-log-in.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { FormNote } from "./FormNote";

const meta: Meta = {
  title: "Phone/FormNote",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-6067",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.xl, padding: space.lg, alignItems: "stretch" }}>
      <FormNote>Resend in 0:24</FormNote>
      <FormNote tone="error">Too many tries. Wait a few minutes and try again.</FormNote>
    </View>
  ),
};

export const Centered: StoryObj = {
  render: () => (
    <View style={{ gap: space.xl, padding: space.lg }}>
      <FormNote align="center">You press send there. The link works once, for 7 days.</FormNote>
      <FormNote align="center" tone="error">
        Check your connection and try again.
      </FormNote>
    </View>
  ),
};
