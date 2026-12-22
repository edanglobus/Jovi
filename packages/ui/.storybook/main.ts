import { createRequire } from "node:module";
import type { StorybookConfig } from "@storybook/react-native-web-vite";
import tailwindcss from "@tailwindcss/vite";
import { uniwind } from "uniwind/vite";

// react-native-svg's web build imports `@react-native/assets-registry`, which React Native 0.88
// no longer ships. On the web, react-native-web's own asset registry does that job.
const assetRegistry = createRequire(import.meta.url).resolve(
  "react-native-web/dist/modules/AssetRegistry",
);

// Web build of the React Native components (react-native-web) and of the web door's primitives
// (`Web/*` stories, Tailwind through its Vite plugin), for review and visual tests.
const config: StorybookConfig = {
  framework: {
    name: "@storybook/react-native-web-vite",
    // Reanimated's worklets need their Babel plugin; Expo's preset adds it in the app.
    options: { pluginReactOptions: { babel: { plugins: ["react-native-worklets/plugin"] } } },
  },
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  core: { disableTelemetry: true },
  viteFinal: (vite) => {
    const alias = vite.resolve?.alias;
    const list = Array.isArray(alias)
      ? alias
      : Object.entries(alias ?? {}).map(([find, replacement]) => ({ find, replacement }));
    vite.plugins = [
      ...(vite.plugins ?? []),
      tailwindcss(),
      // As apps/mobile/metro.config.js, for react-native-web.
      uniwind({ cssEntryFile: ".storybook/phone.css", dtsFile: "src/uniwind-types.d.ts" }),
    ];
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
