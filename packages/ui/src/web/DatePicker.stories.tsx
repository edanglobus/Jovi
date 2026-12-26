// Web DatePicker: empty, picked, an error, and the open month.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { DatePicker } from "./DatePicker";

const meta: Meta = { title: "Web/DatePicker" };
export default meta;

const common = {
  label: "Day",
  placeholder: "Pick a day",
  today: "2026-12-22",
  min: "2026-12-22",
  words: { earlier: "Earlier month", later: "Later month", today: "Today" },
};

function Fields() {
  const [day, setDay] = useState("2026-12-27");
  return (
    <div className="flex max-w-[260px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <DatePicker {...common} value="" onValueChange={setDay} />
      <DatePicker {...common} value={day} onValueChange={setDay} />
      <DatePicker {...common} value="" error="Pick a day" onValueChange={setDay} />
    </div>
  );
}

export const States: StoryObj = { render: () => <Fields /> };
