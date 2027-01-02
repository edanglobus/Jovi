// The Jobs tab's chips, more than fit in the phone's width (design/v4/calendar-customers/phone-jobs.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { FilterChips } from "./FilterChips";

const meta: Meta = {
  title: "Phone/FilterChips",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=405-7184",
  },
};
export default meta;

const labels = ["All", "Needs you 3", "In progress", "Canceled", "This week", "Filters, 1"];
const chips = labels.map((label) => ({ id: label, label, on: label === "All" }));

export const Row: StoryObj = {
  render: () => (
    <View style={{ paddingHorizontal: space.lg }}>
      <FilterChips label="Show" chips={chips} onPress={() => undefined} />
    </View>
  ),
};

const picked = ["Since May 1", "2 or more jobs", "$300 to $3,000 paid"].map((label) => ({
  id: label,
  label,
  on: true,
  removeLabel: `Remove ${label}`,
}));

export const Picked: StoryObj = {
  render: () => (
    <View style={{ paddingHorizontal: space.lg }}>
      <FilterChips label="Picked" chips={picked} onPress={() => undefined} />
    </View>
  ),
};
