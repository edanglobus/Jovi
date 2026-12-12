import { defineConfig } from "tsup";

// One bundled file with all deps inside, so the Docker image needs no node_modules.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  clean: true,
  noExternal: [/.*/],
});
