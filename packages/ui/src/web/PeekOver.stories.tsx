// Web PeekOver: a picture looking over a card's top edge (design v4, first day).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { peek } from "../../testing/story-pictures";
import { Card } from "./Card";
import { PeekOver } from "./PeekOver";

const meta: Meta = {
  title: "Web/PeekOver",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=412-39",
  },
};
export default meta;

export const OverACard: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <PeekOver src={peek.uri} size={300} top={0.2} edge={0.5}>
        <Card>
          <h2 className="m-0 text-title text-text-primary">Get started</h2>
          <p className="m-0 text-body-small text-text-tertiary">2 of 5 done, about 5 minutes.</p>
        </Card>
      </PeekOver>
    </div>
  ),
};

export const SmallScreen: StoryObj = { ...OverACard, tags: ["small-screen"] };
