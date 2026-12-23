// Phone EmptyState: a page with nothing to show (design v4, no jobs and no internet).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Image, View } from "react-native";
import { peek } from "../../testing/story-pictures";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";

const meta: Meta = {
  title: "Phone/EmptyState",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi" },
};
export default meta;

const picture = <Image source={peek} style={{ width: 200, height: 200 }} />;

export const Kinds: StoryObj = {
  render: () => (
    <View className="gap-6 bg-bg-page" style={{ width: 360 }}>
      <EmptyState picture={picture} title="Quiet. Too quiet." body="Add the job here and send it.">
        <Button icon="plus">New job</Button>
      </EmptyState>
      <EmptyState picture={picture} title="Quiet. Too quiet." />
    </View>
  ),
};
