import "./fonts.css";
// The web door's stylesheet for the `Web/*` stories (utilities only, no reset: phone stories keep their look).
import "../src/web/styles.css";
// The phone app's stylesheet for every other story.
import "./phone.css";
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
