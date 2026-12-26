// Phone PictureChoices and PagePicture (design/v4/backgrounds/phone-appearance.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { View } from "react-native";
import { Card } from "./Card";
import { PagePicture } from "./PagePicture";
import { PictureChoices } from "./PictureChoices";

const meta: Meta = {
  title: "Phone/PictureChoices",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=441-8038",
  },
};
export default meta;

const LOOKS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "device", label: "Same as phone" },
] as const;
const BACKGROUNDS = [
  { value: "clean", label: "Clean" },
  { value: "street", label: "Street" },
  { value: "sky", label: "Sky" },
  { value: "sand", label: "Sand" },
  { value: "sage", label: "Sage" },
] as const;

function Both() {
  const [look, setLook] = useState<(typeof LOOKS)[number]["value"]>("light");
  const [background, setBackground] = useState<(typeof BACKGROUNDS)[number]["value"]>("clean");
  return (
    <View className="gap-6 bg-bg-page p-4">
      <Card>
        <PictureChoices
          label="Look"
          choices={LOOKS.map((one) => ({
            ...one,
            picture: <PagePicture look={one.value} background="clean" />,
          }))}
          picked={look}
          onPick={setLook}
        />
      </Card>
      <Card>
        <PictureChoices
          label="Background"
          choices={BACKGROUNDS.map((one) => ({
            ...one,
            picture: <PagePicture look="light" background={one.value} />,
          }))}
          picked={background}
          onPick={setBackground}
        />
      </Card>
    </View>
  );
}

export const LookAndBackground: StoryObj = { render: () => <Both /> };
