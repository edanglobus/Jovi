// Phone DateStepper: a month with nothing after it, and a week (design/v4/insights/phone-my-week.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { DateStepper } from "./DateStepper";

const meta: Meta = { title: "Phone/DateStepper" };
export default meta;

const noop = () => undefined;

export const Kinds: StoryObj = {
  render: () => (
    <View style={{ gap: space.lg, alignItems: "flex-start" }}>
      <DateStepper
        title="December"
        back={{ label: "Month before", onPress: noop }}
        forward={{ label: "Next month" }}
      />
      <DateStepper
        title="Dec 14 to 20"
        back={{ label: "Week before", onPress: noop }}
        forward={{ label: "Next week", onPress: noop }}
      />
    </View>
  ),
};
