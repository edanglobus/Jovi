// Metro with Uniwind (B349): classes in packages/ui become native styles.
import { getDefaultConfig } from "expo/metro-config";
import { withUniwindConfig } from "uniwind/metro";

// Both paths are read from this folder, where Metro runs.
const config = withUniwindConfig(getDefaultConfig(import.meta.dirname), {
  cssEntryFile: "../../packages/ui/src/styles.css",
  dtsFile: "../../packages/ui/src/uniwind-types.d.ts",
});

const resolveAsBefore = config.resolver.resolveRequest;
const fromZod = /[\\/]node_modules[\\/]zod[\\/]/;

// zod brings its messages in 64 languages and Metro can't drop the unused ones: 200 KB (B515).
// We use English, so `z.locales` is not there on the phone.
config.resolver.resolveRequest = (context, name, platform) => {
  const isLanguageList = name === "../locales/index.js" && fromZod.test(context.originModulePath);
  return resolveAsBefore(context, isLanguageList ? "../locales/en.js" : name, platform);
};

export default config;
