import { defineConfig } from "tsup";

// One bundled file with all deps inside, except native addons: esbuild can't bundle a .node file.
// The Dockerfile copies those (today only @node-rs/argon2) into the image's node_modules.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  clean: true,
  noExternal: [/^(?!@node-rs\/argon2)/],
  external: ["@node-rs/argon2"],
  // Bundled CJS deps (exceljs) call require("crypto"); ESM has no require, so give them one.
  banner: {
    js: 'import { createRequire as __jovi_createRequire } from "node:module"; const require = __jovi_createRequire(import.meta.url);',
  },
});
