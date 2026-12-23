// Phone Badge: a dot per tone.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Badge } from "./Badge";

const meta: Meta = {
  title: "Phone/Badge",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const Tones: StoryObj = {
  render: () => (
    <View style={{ gap: space.sm }}>
      <Badge tone="success">Success</Badge>
      <Badge tone="warning">Warning</Badge>
      <Badge tone="error">Error</Badge>
      <Badge tone="info">Info</Badge>
      <Badge tone="neutral">Neutral</Badge>
      <Badge tone="info" hollow>
        Hollow
      </Badge>
    </View>
  ),
};
