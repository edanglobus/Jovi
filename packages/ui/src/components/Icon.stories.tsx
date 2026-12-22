// Every icon in the shared name map (Lucide, design/v4/components.png). Same names on the web door.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { ICONS, type IconName } from "../icons/names";
import { colors, space } from "../tokens";
import { Icon } from "./Icon";

const meta: Meta = { title: "Components/Icon" };
export default meta;

const NAMES = Object.keys(ICONS) as IconName[];

export const Names: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36",
  },
  render: () => (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: space.xl,
        padding: space.lg,
        maxWidth: 360,
      }}
    >
      {NAMES.map((name) => (
        <Icon key={name} name={name} />
      ))}
      <Icon name="bookmark" color={colors.accent} />
      <Icon name="info" color={colors.inkMuted} />
      <Icon name="undo" color={colors.warning} size={24} />
    </View>
  ),
};
