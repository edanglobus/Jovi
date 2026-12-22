// Web Avatar: three sizes and the tints a team gets (Figma 287:36).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Avatar } from "./Avatar";

const meta: Meta = {
  title: "Web/Avatar",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

const TEAM = ["Dana Rosen", "Avi Cohen", "Maya Levi", "Tom Ben", "Noa Katz", "Eli Mor"];

export const Sizes: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4 bg-bg-page p-6 font-sans">
      <div className="flex items-center gap-3">
        <Avatar name="Dana Rosen" size="sm" />
        <Avatar name="Dana Rosen" />
        <Avatar name="Dana Rosen" size="lg" />
      </div>
      <div className="flex items-center gap-3">
        {TEAM.map((name) => (
          <Avatar key={name} name={name} />
        ))}
      </div>
    </div>
  ),
};
