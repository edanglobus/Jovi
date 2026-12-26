import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "vitest/config";

// Both doors, the shared icon name map, haptic and the phone components have unit tests. Phone
// components render through react-native-web (as in Storybook); their looks are checked there.
const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    // React Native packages ship `.web.js` files for react-native-web.
    extensions: [
      ".web.tsx",
      ".web.ts",
      ".web.mjs",
      ".web.js",
      ".tsx",
      ".ts",
      ".mjs",
      ".js",
      ".json",
    ],
    alias: [
      { find: /^react-native$/, replacement: require.resolve("react-native-web") },
      // Its ES build (the CommonJS one needs native react-native), web files picked above.
      {
        find: /^react-native-svg$/,
        replacement: join(
          dirname(require.resolve("react-native-svg/package.json")),
          "lib/module/index.js",
        ),
      },
      {
        find: /^uniwind$/,
        replacement: join(import.meta.dirname, "testing/uniwind.fake.ts"),
      },
      // Same alias as .storybook/main.ts: RN 0.88 no longer ships this file.
      {
        find: "@react-native/assets-registry/registry",
        replacement: require.resolve("react-native-web/dist/modules/AssetRegistry"),
      },
    ],
  },
  test: {
    include: [
      "src/*.test.{ts,tsx}",
      "src/web/**/*.test.{ts,tsx}",
      "src/icons/**/*.test.ts",
      "src/components/*.test.tsx",
      "src/motion/*.test.ts",
    ],
    environment: "node",
    server: { deps: { inline: ["lucide-react-native", "react-native-svg"] } },
  },
});
