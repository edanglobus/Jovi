// Info notice. Figma "Today / Businesses left out / Banner" (N.5). Warning notice: Figma
// "Account / Change password / Default" (L.1), new-edit-job-and-login-edits.
// Picture: design/mobile/new-new-job-extras-sign-out-and-notices/today-businesses-left-out-banner.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Notice } from "./Notice";

const meta: Meta = { title: "Components/Notice" };
export default meta;

export const LeftOut: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=209-8834",
  },
  render: () => (
    <View style={{ width: 360, padding: space.lg }}>
      <Notice
        title="Some businesses are not shown"
        body="You belong to more businesses than the app can load at once. Jobs from some of them are missing here."
      />
    </View>
  ),
};

export const Warning: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=223-21874",
  },
  render: () => (
    <View style={{ width: 360, padding: space.lg }}>
      <Notice tone="warning" body="Saving logs you out on your other devices, for safety." />
    </View>
  ),
};
