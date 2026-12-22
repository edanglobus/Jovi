// Metro with Uniwind (B349): classes in packages/ui become native styles.
import { getDefaultConfig } from "expo/metro-config";
import { withUniwindConfig } from "uniwind/metro";

// Both paths are read from this folder, where Metro runs.
export default withUniwindConfig(getDefaultConfig(import.meta.dirname), {
  cssEntryFile: "../../packages/ui/src/styles.css",
  dtsFile: "../../packages/ui/src/uniwind-types.d.ts",
});
