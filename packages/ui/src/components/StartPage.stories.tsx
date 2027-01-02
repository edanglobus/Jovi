// Phone StartPage: while the app opens (servlex-look, 10).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { StartPage } from "./StartPage";

const meta: Meta = {
  title: "Phone/StartPage",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=413-310",
  },
};
export default meta;

export const Default: StoryObj = {
  tags: ["still"],
  render: () => (
    <View style={{ height: 780 }}>
      <StartPage name="Servlex" line="Your day, sorted" />
    </View>
  ),
};
