// Web AnswerTiles: how they paid, in a form where the pick waits for the page's own button.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { AnswerTiles } from "./AnswerTiles";

const meta: Meta = { title: "Web/AnswerTiles" };
export default meta;

const answers = ["Cash", "Card", "Zelle", "Venmo", "Check", "Not paid yet"].map((label) => ({
  id: label,
  label,
}));

function Tiles() {
  const [picked, setPicked] = useState<string | null>("Card");
  return (
    <div className="max-w-[420px] bg-bg-surface p-3">
      <AnswerTiles field label="How" answers={answers} picked={picked} onAnswer={setPicked} />
    </div>
  );
}

export const Picked: StoryObj = { render: () => <Tiles /> };
