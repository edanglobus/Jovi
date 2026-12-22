// The phone door's engine (B349): classes become styles, a press scales. A box with no text, so
// its picture is the same on every machine.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Pressable } from "react-native";
import Animated from "react-native-reanimated";
import { usePressScale } from "../motion/use-press-scale";

const meta: Meta = {
  title: "Foundations/Phone door",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=41-309",
  },
};
export default meta;

function PressBox() {
  const { style, onPressIn, onPressOut } = usePressScale();
  return (
    <Animated.View style={style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Press me"
        className="h-24 rounded-card bg-action-primary p-4"
        onPressIn={onPressIn}
        onPressOut={onPressOut}
      />
    </Animated.View>
  );
}

export const PhoneDoor: StoryObj = { render: () => <PressBox /> };
