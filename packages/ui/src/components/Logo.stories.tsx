// Phone Logo (design/v4/login/phone-log-in.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { mark } from "../../testing/story-pictures";
import { space } from "../tokens";
import { Logo } from "./Logo";

const meta: Meta = {
  title: "Phone/Logo",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-6067",
  },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.xl, padding: space.lg, alignItems: "flex-start" }}>
      <Logo label="Servlex" mark={mark} />
      <Logo label="Servlex" mark={mark} collapsed size={96} />
    </View>
  ),
};
