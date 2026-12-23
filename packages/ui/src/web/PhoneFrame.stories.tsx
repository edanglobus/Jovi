// Web PhoneFrame: an empty phone to draw a screen in (design v4 onboarding).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PhoneFrame } from "./PhoneFrame";

const meta: Meta = { title: "Web/PhoneFrame" };
export default meta;

export const Frame: StoryObj = {
  render: () => (
    <PhoneFrame>
      <p className="m-0 text-heading-1">New job</p>
    </PhoneFrame>
  ),
};
