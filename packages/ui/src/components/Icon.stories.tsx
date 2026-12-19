// Figma "Icon/*" glyphs used so far. Picture: design/components/06-icons.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors, space } from "../tokens";
import { Icon } from "./Icon";

const meta: Meta = { title: "Components/Icon" };
export default meta;

export const Names: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=209-8942",
  },
  render: () => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xl, padding: space.lg }}>
      <Icon name="chevron-back" />
      <Icon name="chevron-forward" color={colors.inkMuted} />
      <Icon name="bookmark" color={colors.accent} />
      <Icon name="info" color={colors.inkMuted} />
      <Icon name="undo" color={colors.warning} />
    </View>
  ),
};
