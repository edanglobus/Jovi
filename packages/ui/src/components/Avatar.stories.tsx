// Phone Avatar: three sizes and the tints a team gets.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Avatar } from "./Avatar";

const meta: Meta = {
  title: "Phone/Avatar",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

const TEAM = ["Avi Cohen", "Maya Levi", "Tom Ben", "Noa Katz", "Eli Mor"];
const row = { flexDirection: "row", alignItems: "center", gap: space.md } as const;

export const Sizes: StoryObj = {
  render: () => (
    <View style={{ gap: space.md }}>
      <View style={row}>
        <Avatar name="Dana Rosen" size="sm" />
        <Avatar name="Dana Rosen" />
        <Avatar name="Dana Rosen" size="lg" />
      </View>
      <View style={row}>
        {TEAM.map((name) => (
          <Avatar key={name} name={name} />
        ))}
      </View>
    </View>
  ),
};
