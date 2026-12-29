// Figma "Components · Icon Buttons". Picture: design/components/08-icon-buttons.png

import { tokens } from "@jovi/shared";
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { IconButton } from "./IconButton";

const meta: Meta = { title: "Components/IconButton" };
export default meta;

const noop = () => undefined;

export const Styles: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=42-418",
  },
  render: () => (
    <View style={{ flexDirection: "row", gap: space.md }}>
      {(["plain", "tinted", "filled"] as const).map((look) =>
        ([36, 44, 48] as const).map((size) => (
          <IconButton
            key={`${look}-${size}`}
            icon="chevron-back"
            accessibilityLabel="Back"
            look={look}
            size={size}
            onPress={noop}
          />
        )),
      )}
    </View>
  ),
};

/** No box: the X of the Get started card (B330). */
export const Bare: StoryObj = {
  render: () => (
    <View style={{ flexDirection: "row", gap: space.md }}>
      <IconButton icon="x" look="bare" size={44} accessibilityLabel="Hide" onPress={noop} />
    </View>
  ),
};

/** The Servlex look: at the end of a big title, and the X of a sheet. */
export const Circles: StoryObj = {
  render: () => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        padding: space.md,
        backgroundColor: tokens.color.semantic.bg.page,
      }}
    >
      <IconButton
        icon="calendar"
        look="round"
        size={44}
        accessibilityLabel="Calendar"
        onPress={noop}
      />
      <IconButton icon="x" look="quiet" size={32} accessibilityLabel="Close" onPress={noop} />
    </View>
  ),
};
