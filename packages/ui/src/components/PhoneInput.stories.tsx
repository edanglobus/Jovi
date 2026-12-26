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

const words = {
  label: "Country code",
  search: "Search by country or code",
  none: "No country found.",
  close: "Cancel",
};

function Countries() {
  const [phone, setPhone] = useState("+972 050-123-4567");
  return <PhoneInput label="Phone" value={phone} onChangeText={setPhone} countries={words} />;
}

export const AnyCountry: StoryObj = { render: () => <Countries /> };
