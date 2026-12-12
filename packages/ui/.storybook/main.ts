import type { StorybookConfig } from "@storybook/react-native-web-vite";

// Web build of the React Native components (react-native-web), for review and visual tests.
const config: StorybookConfig = {
  framework: { name: "@storybook/react-native-web-vite", options: {} },
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  core: { disableTelemetry: true },
};

export default config;
