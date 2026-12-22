// Code boxes: the next box is blue, a wrong code is red (design/v4/login).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { CodeBoxes } from "./CodeBoxes";

const meta: Meta = { title: "Components/CodeBoxes" };
export default meta;

export const States: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
  render: () => (
    <View style={{ width: 400, padding: space.lg, gap: space.lg }}>
      <CodeBoxes
        digits="48"
        onChange={() => undefined}
        hasError={false}
        editable
        accessibilityLabel="Code"
      />
      <CodeBoxes
        digits="482917"
        onChange={() => undefined}
        hasError
        editable={false}
        accessibilityLabel="Code"
      />
    </View>
  ),
};
