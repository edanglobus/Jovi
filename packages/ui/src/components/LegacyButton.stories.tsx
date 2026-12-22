// Figma "Components · Buttons". Picture: design/components/07-buttons.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { LegacyButton as Button, type LegacyButtonVariant } from "./LegacyButton";

const meta: Meta = { title: "Components/Button" };
export default meta;

const variants: LegacyButtonVariant[] = [
  "primary",
  "accent",
  "tinted",
  "ghost",
  "destructive",
  "outline",
];
const noop = () => undefined;

export const Variants: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=42-270",
  },
  render: () => (
    <View style={{ gap: space.md, width: 340 }}>
      {variants.map((variant) => (
        <View key={variant} style={{ gap: space.sm }}>
          <Button label="Button" variant={variant} onPress={noop} />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button label="Button" variant={variant} size="medium" onPress={noop} />
            <Button label="Button" variant={variant} size="small" onPress={noop} />
            <Button label="Button" variant={variant} size="medium" disabled onPress={noop} />
          </View>
        </View>
      ))}
    </View>
  ),
};
