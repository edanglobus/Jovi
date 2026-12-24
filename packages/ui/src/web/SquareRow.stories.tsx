// Web SquareRow: ten, a few, and ten in a narrow card.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import type { ChartTone } from "./ChartLink";
import { SquareRow } from "./SquareRow";

const meta: Meta = {
  title: "Web/SquareRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

const TEN: ChartTone[] = [
  ...Array<ChartTone>(6).fill("solid"),
  "striped",
  "striped",
  "gray",
  "gray",
];

export const Squares: StoryObj = {
  render: () => (
    <div className="flex w-[360px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <SquareRow tones={TEN} />
      <SquareRow tones={["solid", "striped", "gray"]} />
      <div className="w-[200px]">
        <SquareRow tones={TEN} />
      </div>
    </div>
  ),
};
