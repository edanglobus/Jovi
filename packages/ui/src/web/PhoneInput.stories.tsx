// Web PhoneInput: empty, a number, an error.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { PhoneInput } from "./PhoneInput";

const meta: Meta = { title: "Web/PhoneInput" };
export default meta;

function Fields() {
  const [value, setValue] = useState("512-201-4410");
  return (
    <div className="flex max-w-[400px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <PhoneInput label="Phone" value="" onValueChange={setValue} />
      <PhoneInput label="Phone" value={value} onValueChange={setValue} />
      <PhoneInput label="Phone" value="512-201" error="Enter a phone." onValueChange={setValue} />
    </div>
  );
}

export const States: StoryObj = { render: () => <Fields /> };

function Countries() {
  const [value, setValue] = useState("+972 050-123-4567");
  const countries = { label: "Country code" };
  return (
    <div className="flex max-w-[400px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <PhoneInput label="Phone" value="" onValueChange={setValue} countries={countries} />
      <PhoneInput
        label="Phone"
        size="lg"
        value={value}
        onValueChange={setValue}
        countries={countries}
      />
      <PhoneInput
        label="Phone"
        value="+1"
        error="Check the phone number and its country"
        onValueChange={setValue}
        countries={countries}
      />
    </div>
  );
}

export const AnyCountry: StoryObj = { render: () => <Countries /> };
