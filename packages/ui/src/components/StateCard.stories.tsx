// Screen states. Figma "Components · Messages & Overlays" (EmptyState, Type=Error, Type=Offline).
// Picture: design/components/14-messages-and-overlays.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { StateCard } from "./StateCard";

const meta: Meta = { title: "Components/StateCard" };
export default meta;

const noop = () => undefined;

export const Tones: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=62-842",
  },
  render: () => (
    <View style={{ gap: space.xl, width: 360 }}>
      <StateCard inline tone="neutral" title="Loading…" />
      <StateCard
        inline
        tone="neutral"
        title="No jobs match"
        body="Try fewer filters."
        action={{ label: "Clear filters", onPress: noop, variant: "accent" }}
      />
      <StateCard
        inline
        tone="danger"
        title="Couldn't load"
        body="Something went wrong."
        action={{ label: "Try again", onPress: noop }}
      />
      <StateCard
        inline
        tone="warning"
        title="You're offline"
        body="Showing the last saved copy."
        action={{ label: "Check connection", onPress: noop }}
      />
    </View>
  ),
};
