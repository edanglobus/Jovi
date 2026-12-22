import "./fonts.css";
// The phone app's stylesheet. Before the web's: both hold `px-4`, and a later copy would beat the
// web's `@min-[400px]:px-6` (B350). Phone classes have no such variants, so they don't mind.
import "./phone.css";
// The web door's stylesheet for the `Web/*` stories (utilities only, no reset: phone stories keep their look).
import "../src/web/styles.css";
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
