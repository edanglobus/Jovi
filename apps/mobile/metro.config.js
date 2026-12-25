// Metro with Uniwind (B349): classes in packages/ui become native styles.
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { getDefaultConfig } from "expo/metro-config";
import { withUniwindConfig } from "uniwind/metro";

// Both paths are read from this folder, where Metro runs.
const config = withUniwindConfig(getDefaultConfig(import.meta.dirname), {
  cssEntryFile: "../../packages/ui/src/styles.css",
  dtsFile: "../../packages/ui/src/uniwind-types.d.ts",
});

// The API's docs stay out of the phone app (B624).
config.transformer.babelTransformerPath = join(import.meta.dirname, "without-api-docs.js");
const fromShared = /[\\/]packages[\\/]shared[\\/]src[\\/]index\.ts$/;

const resolveAsBefore = config.resolver.resolveRequest;
const fromZod = /[\\/]node_modules[\\/]zod[\\/]/;

// zod brings its messages in 64 languages and Metro can't drop the unused ones: 200 KB (B515).
// We use English, so `z.locales` is not there on the phone.
const forZod = (from, name) =>
  name === "../locales/index.js" && fromZod.test(from) ? "../locales/en.js" : name;

// The same for two parts nothing here calls (B575): `z.compile` writes code while it runs, which the
// phone's engine can't do, and `z.fromJSONSchema`. Both are undefined on the phone.
const ZOD_LEFT_OUT = ["./compile.js", "./from-json-schema.js"];

// Uniwind's colors: only CSS ones, not all of culori (B575). culori is Uniwind's package, not ours,
// and its `exports` hide the single files, so they are found by path.
const uniwindColors = join(import.meta.dirname, "uniwind-colors.js");
const uniwind = realpathSync(createRequire(import.meta.url).resolve("uniwind/package.json"));
const culori = dirname(createRequire(uniwind).resolve("culori/package.json"));
const fromUniwind = /[\\/]node_modules[\\/]uniwind[\\/]/;

function uniwindColorFile(from, name) {
  if (name === "culori" && fromUniwind.test(from)) return uniwindColors;
  const isOneFile = from === uniwindColors && name.startsWith("culori/");
  return isOneFile ? join(culori, name.slice("culori/".length)) : undefined;
}

config.resolver.resolveRequest = (context, name, platform) => {
  const from = context.originModulePath;
  const filePath = uniwindColorFile(from, name);
  if (filePath) return { type: "sourceFile", filePath };
  // `buildOpenApi` writes openapi.yaml: undefined on the phone.
  if (name === "./contract/openapi" && fromShared.test(from)) return { type: "empty" };
  if (ZOD_LEFT_OUT.includes(name) && fromZod.test(from)) return { type: "empty" };
  return resolveAsBefore(context, forZod(from, name), platform);
};

export default config;
