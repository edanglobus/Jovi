// Web PictureChoices: a pick from small pictures (design/v4/backgrounds/web-appearance).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { PictureChoices } from "./PictureChoices";

const meta: Meta = { title: "Web/PictureChoices" };
export default meta;

const page = (look: "light" | "dark") => (
  <span data-look={look} className="block h-40 bg-bg-page p-3">
    <span className="block h-12 rounded-control border border-solid border-border-default bg-bg-surface" />
  </span>
);
const choices = [
  { value: "light", label: "Light", picture: page("light") },
  { value: "dark", label: "Dark", picture: page("dark") },
  { value: "device", label: "Same as computer", picture: page("light") },
] as const;

function Looks({ width }: { width: string }) {
  const [picked, setPicked] = useState<(typeof choices)[number]["value"]>("light");
  return (
    <div className={`bg-bg-surface p-3 ${width}`}>
      <PictureChoices label="Look" choices={choices} picked={picked} onPick={setPicked} />
    </div>
  );
}

export const Wide: StoryObj = { render: () => <Looks width="w-[600px]" /> };
export const Phone: StoryObj = { render: () => <Looks width="w-[320px]" /> };
export const Dark: StoryObj = {
  render: () => (
    <div data-look="dark">
      <Looks width="w-[600px]" />
    </div>
  ),
};
