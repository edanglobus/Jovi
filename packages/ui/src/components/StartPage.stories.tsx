// Phone StartPage: while the app opens (design v4, start).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Image, View } from "react-native";
import { figure, mark } from "../../testing/story-pictures";
import { Logo } from "./Logo";
import { StartPage } from "./StartPage";

const meta: Meta = {
  title: "Phone/StartPage",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=413-310",
  },
};
export default meta;

export const Default: StoryObj = {
  render: () => (
    <View style={{ height: 780 }}>
      <StartPage
        picture={<Image source={figure} style={{ width: 300, height: 300 }} />}
        logo={<Logo label="Servlex" mark={mark} />}
        line="Getting your day ready"
      />
    </View>
  ),
};
