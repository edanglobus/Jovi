// Phone PeekOver: a picture looking over a card's top edge (design v4, first day).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Text, View } from "react-native";
import { peek } from "../../testing/story-pictures";
import { Card } from "./Card";
import { PeekOver } from "./PeekOver";

const meta: Meta = {
  title: "Phone/PeekOver",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=413-426",
  },
};
export default meta;

export const OverACard: StoryObj = {
  render: () => (
    <View className="gap-6 bg-bg-page p-4">
      {[340, 240].map((width) => (
        <View key={width} style={{ width }}>
          <PeekOver source={peek} size={280} top={0.2} edge={0.5}>
            <Card>
              <Text className="font-sans text-title text-text-primary">Get started</Text>
            </Card>
          </PeekOver>
        </View>
      ))}
    </View>
  ),
};
