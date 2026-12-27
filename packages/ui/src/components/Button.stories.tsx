// Phone Button: four looks, three sizes, disabled and loading.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Button } from "./Button";

const meta: Meta = {
  title: "Phone/Button",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-448",
  },
};
export default meta;

export const Variants: StoryObj = {
  render: () => (
    <View style={{ gap: space.md, width: 340 }}>
      <Button>Primary</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="tertiary">Tertiary</Button>
      <Button variant="destructive">Destructive</Button>
      <Button variant="quietDestructive">Quiet destructive</Button>
    </View>
  ),
};

export const Sizes: StoryObj = {
  render: () => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Button icon="plus" size="sm" variant="secondary">
        Small
      </Button>
      <Button icon="plus" size="md" variant="tertiary">
        Medium
      </Button>
      <Button icon="plus" size="xl" variant="destructive">
        Large
      </Button>
    </View>
  ),
};

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.md, width: 340 }}>
      <Button disabled>Disabled</Button>
      <Button variant="destructive" disabled>
        Disabled destructive
      </Button>
      <Button icon="plus" loading>
        Loading
      </Button>
    </View>
  ),
};
