import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { contractWithoutDocs } from "./scripts/contract-without-docs";
import { devConfigFromRootEnv } from "./scripts/dev-config";
import { wordsWhereUsed } from "./scripts/words-where-used";

const webDir = fileURLToPath(new URL(".", import.meta.url));
const BUILD_ONLY = "JOVI_BUILD_ONLY_";
const commit = loadEnv("production", webDir, BUILD_ONLY).JOVI_BUILD_ONLY_COMMIT ?? "";

// Static single page app. No env baked in: settings come from /config.json at startup.
export default defineConfig({
  // Dev only: /config.json from the root .env (scripts/dev-config.ts)
  // Build only: each word of en.ts loads with the code that names it (scripts/words-where-used.ts)
  // Build only: the API contract without the words of its docs page (scripts/contract-without-docs.ts)
  // Tailwind v4 for @jovi/ui/web/styles.css (B341); the theme and classes live in packages/ui.
  plugins: [
    wordsWhereUsed(webDir),
    contractWithoutDocs(webDir),
    tailwindcss(),
    react(),
    devConfigFromRootEnv(fileURLToPath(new URL("../..", import.meta.url))),
  ],
  envPrefix: BUILD_ONLY,
  // The commit this was built from (B328, src/build-info.ts): a fact of the build, never a setting.
  define: { __BUILD_COMMIT__: JSON.stringify(commit) },
  // B118: the remembered session cookie is first-party only on the web's own origin, so the dev
  // server forwards these routes to the local API. Hosted: the API serves the web on
  // its own origin (B107, ADR 0021).
  // /v1 too: the API sends no CORS headers, so in dev the web calls it on its own origin
  // (scripts/dev-config.ts points EXPO_PUBLIC_API_URL here). Hosted: same origin (ADR 0021).
  // 8080 is the API's PORT in .env.example; change both together (config.test.ts checks it).
  server: {
    proxy: { "/auth/web-session": "http://localhost:8080", "/v1": "http://localhost:8080" },
  },
});
