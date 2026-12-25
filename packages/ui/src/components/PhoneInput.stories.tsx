// Phone PhoneInput: a US number as it is typed (B621). The states of its look are Input's.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { PhoneInput } from "./PhoneInput";

const meta: Meta = { title: "Phone/PhoneInput" };
export default meta;

function Typed() {
  const [phone, setPhone] = useState("718-555-0142");
  return <PhoneInput label="Phone" value={phone} onChangeText={setPhone} />;
}

export const Default: StoryObj = { render: () => <Typed /> };
