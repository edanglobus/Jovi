import { defineConfig } from "tsup";

// One bundled file with all deps inside, so the Docker image needs no node_modules.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  clean: true,
  noExternal: [/.*/],
  // Bundled CJS deps (exceljs) call require("crypto"); ESM has no require, so give them one.
  banner: {
    js: 'import { createRequire as __jovi_createRequire } from "node:module"; const require = __jovi_createRequire(import.meta.url);',
  },
});
