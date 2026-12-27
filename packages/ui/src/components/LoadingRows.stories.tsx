// Phone LoadingRows in GroupCards: an owner's Today before its first read (B821).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { GroupCard } from "./GroupCard";
import { LoadingRows } from "./LoadingRows";

const meta: Meta = {
  title: "Phone/LoadingRows",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi" },
};
export default meta;

export const InCards: StoryObj = {
  render: () => (
    <View className="gap-4 bg-bg-page p-4" style={{ width: 393 }}>
      <GroupCard title="Needs you">
        <LoadingRows />
      </GroupCard>
      <GroupCard title="Your techs">
        <LoadingRows rows={3} shape="avatar" />
      </GroupCard>
    </View>
  ),
};
