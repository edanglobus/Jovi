// Web ChoiceTiles: a pick from tiles with an icon (design v4 onboarding, web-setup-1-trade).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { ChoiceTiles } from "./ChoiceTiles";
import { JobTypeIcon } from "./JobTypeIcon";

const meta: Meta = { title: "Web/ChoiceTiles" };
export default meta;

const choices = [
  { value: "plumbing", label: "Plumbing", icon: <JobTypeIcon name="droplets" size={24} /> },
  { value: "electrical", label: "Electrical", icon: <JobTypeIcon name="zap" size={24} /> },
  { value: "other", label: "Something else", icon: <JobTypeIcon name="more" size={24} /> },
] as const;
type Value = (typeof choices)[number]["value"];

function Tiles({ start, error }: { start: Value | null; error?: string }) {
  const [picked, setPicked] = useState(start);
  return (
    <div className="max-w-[480px] bg-bg-surface p-3">
      <ChoiceTiles
        label="Your work"
        choices={choices}
        picked={picked}
        onPick={setPicked}
        error={error}
      />
    </div>
  );
}

export const Picked: StoryObj = { render: () => <Tiles start="plumbing" /> };
export const Missing: StoryObj = {
  render: () => <Tiles start={null} error="Pick the work you do most." />,
};
