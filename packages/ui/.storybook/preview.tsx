import "./fonts.css";
import type { Preview } from "@storybook/react-native-web-vite";
import { colors } from "../src/tokens";

const preview: Preview = {
  parameters: {
    backgrounds: { options: { app: { name: "App", value: colors.background } } },
    layout: "padded",
  },
  initialGlobals: { backgrounds: { value: "app" } },
};

export default preview;
