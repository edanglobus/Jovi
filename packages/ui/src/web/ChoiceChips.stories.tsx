// Web ChoiceChips: nothing picked, one picked with More, an error, off (design/v4/side-panel).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChoiceChips } from "./ChoiceChips";

const meta: Meta = { title: "Web/ChoiceChips" };
export default meta;

const types = ["Lockout", "Rekey", "Car key", "Lock change"].map((label) => ({
  value: label,
  label,
}));
const nothing = () => undefined;
const rest = { choices: types, onPick: nothing };

export const States: StoryObj = {
  render: () => (
    <div className="flex w-[512px] flex-col gap-5 bg-bg-surface p-6 font-sans">
      <ChoiceChips
        {...rest}
        label="Job type"
        picked="Lockout"
        more={{ label: "More", onMore: nothing }}
      />
      <ChoiceChips {...rest} label="Not picked" picked={null} error="Required" />
      <ChoiceChips {...rest} label="Off" picked="Rekey" disabled />
    </div>
  ),
};
