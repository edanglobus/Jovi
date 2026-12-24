// Phone ProgressBar: none, some and all done (Figma 294:732, design/v4/v0-release/phone-get-started.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Card } from "./Card";
import { ProgressBar } from "./ProgressBar";

const meta: Meta = {
  title: "Phone/ProgressBar",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=294-732",
  },
};
export default meta;

export const Values: StoryObj = {
  render: () => (
    <Card>
      <View style={{ gap: space.xl }}>
        <ProgressBar label="Nothing done" value={0} max={5} />
        <ProgressBar label="Get started" value={2} max={5} />
        <ProgressBar label="All done" value={5} max={5} />
      </View>
    </Card>
  ),
};

export const Steps: StoryObj = {
  render: () => (
    <Card>
      <ProgressBar steps label="7 more jobs" value={3} max={10} />
    </Card>
  ),
};
