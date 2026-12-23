// Web PreviewPanel: a phone made of parts on the warm panel (design v4 onboarding).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PhoneFrame } from "./PhoneFrame";
import { PreviewPanel } from "./PreviewPanel";

const meta: Meta = { title: "Web/PreviewPanel" };
export default meta;

export const Phone: StoryObj = {
  render: () => (
    <div className="flex h-[720px] max-w-[748px] bg-bg-surface p-3">
      <PreviewPanel title="Your job list, ready before the first call.">
        <PhoneFrame>
          <p className="m-0 text-heading-1">New job</p>
        </PhoneFrame>
      </PreviewPanel>
    </div>
  ),
};
