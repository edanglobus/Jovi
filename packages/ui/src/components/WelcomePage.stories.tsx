// Phone WelcomePage (design/v4/login/phone-welcome.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Image, View } from "react-native";
import { figure, mark, phone } from "../../testing/story-pictures";
import { Button } from "./Button";
import { Logo } from "./Logo";
import { WelcomePage } from "./WelcomePage";

const meta: Meta = {
  title: "Phone/WelcomePage",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-5990",
  },
};
export default meta;

export const Default: StoryObj = {
  render: () => (
    <View style={{ height: 780 }}>
      <WelcomePage
        logo={<Logo label="Servlex" mark={mark} />}
        picture={phone}
        beside={<Image source={figure} style={{ width: "100%", height: "100%" }} />}
        title="Your day, sorted"
        subtitle="Jobs, techs and money in one place."
        note="By continuing you agree to the Terms and Privacy Policy."
      >
        <Button>Log in</Button>
        <Button variant="secondary">Create account</Button>
      </WelcomePage>
    </View>
  ),
};
