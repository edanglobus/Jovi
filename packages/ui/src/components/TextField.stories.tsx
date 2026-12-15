// Figma "Components · Inputs & Search". Picture: design/components/09-inputs-and-search.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { TextField } from "./TextField";

const meta: Meta = { title: "Components/TextField" };
export default meta;

export const States: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=42-446",
  },
  render: () => (
    <View style={{ gap: space.lg, width: 340 }}>
      <TextField label="Customer name" placeholder="Maria Lopez" helper="Helper text" />
      <TextField label="Customer name" value="Maria Lopez" helper="Helper text" />
      <TextField label="Phone number" prefix="+1" value="(555) 214-0198" />
      <TextField label="Phone number" prefix="+1" value="555" error="Enter a valid US number" />
      <TextField label="Customer name" value="Maria Lopez" editable={false} />
      <TextField
        label="Note"
        multiline
        value="The gate code does not work and the customer moved the time twice. Can't make it."
      />
    </View>
  ),
};
