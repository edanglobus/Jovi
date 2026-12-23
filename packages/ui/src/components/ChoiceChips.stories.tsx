// Chips for one pick, as on New job (lead source) and Close job (payment method, who paid).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { ChoiceChips } from "./ChoiceChips";

const meta: Meta = { title: "Components/ChoiceChips" };
export default meta;

// Stories only show the look: a pick does nothing.
const noop = (_value: string | null) => undefined;

const jobTypes = ["Lockout", "Rekey", "Car key", "Lock change"].map((label) => ({
  value: label,
  label,
}));

export const WithMore: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=331-3368",
  },
  render: () => (
    <ChoiceChips
      label="Job type"
      choices={jobTypes}
      picked="Lockout"
      onPick={noop}
      more={{ label: "More", onMore: () => undefined }}
    />
  ),
};

const methods = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
] as const;

export const States: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=16-43",
  },
  render: () => (
    <View style={{ gap: space.lg, width: 340 }}>
      <ChoiceChips label="Payment method" choices={methods} picked="cash" onPick={noop} />
      <ChoiceChips label="Payment method" choices={methods} picked={null} onPick={noop} />
      <ChoiceChips
        label="Payment method"
        choices={methods}
        picked={null}
        onPick={noop}
        error="Pick how the customer paid"
      />
    </View>
  ),
};
