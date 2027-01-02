// Web RowButton (B1025, design/v4/servlex-look 75).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { RowButton } from "./RowButton";

const meta: Meta = { title: "Web/RowButton" };
export default meta;

const stay = () => undefined;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex max-w-[400px] items-center gap-3 bg-bg-surface p-6 font-sans">
      <RowButton onClick={stay}>Change</RowButton>
      <RowButton icon="plus" onClick={stay}>
        Add
      </RowButton>
      <RowButton icon="check" disabled onClick={stay}>
        Done
      </RowButton>
      <RowButton href="#team">Edit</RowButton>
    </div>
  ),
};
