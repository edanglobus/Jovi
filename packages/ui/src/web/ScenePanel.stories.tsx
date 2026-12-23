// Web ScenePanel: one line over a whole picture (Figma 413:1006).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ScenePanel } from "./ScenePanel";

// Plain shapes stand in for the app's picture: the apps own theirs.
const scene = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 600"><rect x="140" y="330" width="250" height="160" rx="10" fill="royalblue"/><rect x="190" y="490" width="20" height="70"/><rect x="310" y="490" width="20" height="70"/><rect x="415" y="20" width="258" height="544" rx="40"/><rect x="421" y="26" width="246" height="532" rx="34" fill="white"/></svg>',
)}`;

const meta: Meta = {
  title: "Web/ScenePanel",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=413-1006",
  },
};
export default meta;

export const Panel: StoryObj = {
  render: () => (
    <div className="flex h-[720px] max-w-[748px] bg-bg-surface p-3">
      <ScenePanel title="See what needs you, then get on with the day.">
        <img src={scene} alt="" width={720} height={600} />
      </ScenePanel>
    </div>
  ),
};
