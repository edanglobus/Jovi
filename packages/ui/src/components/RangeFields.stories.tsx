import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { NewGroups } from "../group-look";
import { space } from "../tokens";
import { RangeFields } from "./RangeFields";

const meta: Meta = { title: "Phone/RangeFields" };
export default meta;

const words = { from: "From", to: "To", any: "Any" };
const still = { onChange: () => undefined, onDone: () => undefined };

export const Both: StoryObj = {
  render: () => (
    <NewGroups>
      <View style={{ padding: space.lg, gap: space.lg }}>
        <RangeFields
          {...{ words, ...still }}
          label="Paid you"
          inputMode="decimal"
          from="$300"
          to=""
        />
        <RangeFields
          {...{ words, ...still }}
          label="Jobs"
          inputMode="numeric"
          from="5"
          to="2"
          error="From is more than To"
        />
      </View>
    </NewGroups>
  ),
};
