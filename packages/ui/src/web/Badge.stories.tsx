// Web Badge: every tone, a dot and plain text (design/v4/components.png, Figma 287:36).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Badge, type BadgeTone } from "./Badge";

const meta: Meta = {
  title: "Web/Badge",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

const TONES: [BadgeTone, string][] = [
  ["success", "Done"],
  ["warning", "On the way"],
  ["error", "Canceled"],
  ["info", "Scheduled"],
  ["neutral", "New"],
];

export const Tones: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4 bg-bg-page p-6 font-sans">
      <div className="flex flex-wrap items-center gap-5 rounded-card bg-bg-surface p-4">
        {TONES.map(([tone, label]) => (
          <Badge key={tone} tone={tone}>
            {label}
          </Badge>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-5 p-4">
        {TONES.map(([tone, label]) => (
          <Badge key={tone} tone={tone}>
            {label}
          </Badge>
        ))}
      </div>
    </div>
  ),
};
