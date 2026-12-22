import { createRequire } from "node:module";
import type { StorybookConfig } from "@storybook/react-native-web-vite";
import tailwindcss from "@tailwindcss/vite";

// react-native-svg's web build imports `@react-native/assets-registry`, which React Native 0.88
// no longer ships. On the web, react-native-web's own asset registry does that job.
const assetRegistry = createRequire(import.meta.url).resolve(
  "react-native-web/dist/modules/AssetRegistry",
);

// Web build of the React Native components (react-native-web) and of the web door's primitives
// (`Web/*` stories, Tailwind through its Vite plugin), for review and visual tests.
const config: StorybookConfig = {
  framework: { name: "@storybook/react-native-web-vite", options: {} },
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  core: { disableTelemetry: true },
  viteFinal: (vite) => {
    const alias = vite.resolve?.alias;
    const list = Array.isArray(alias)
      ? alias
      : Object.entries(alias ?? {}).map(([find, replacement]) => ({ find, replacement }));
    vite.plugins = [...(vite.plugins ?? []), tailwindcss()];
    vite.resolve = {
      ...vite.resolve,
      alias: [
        ...list,
        { find: "@react-native/assets-registry/registry", replacement: assetRegistry },
      ],
    };
    return vite;
  },
};

export default config;
