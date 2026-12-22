// Phone Card.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Text } from "react-native";
import { textStyles } from "../tokens";
import { Card } from "./Card";

const meta: Meta = {
  title: "Phone/Card",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const Surface: StoryObj = {
  render: () => (
    <Card>
      <Text style={textStyles.body}>Card</Text>
    </Card>
  ),
};
