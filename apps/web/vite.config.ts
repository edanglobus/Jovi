import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { devConfigFromRootEnv } from "./scripts/dev-config";

// Static single page app. No env baked in: settings come from /config.json at startup.
export default defineConfig({
  // Dev only: /config.json from the root .env (scripts/dev-config.ts)
  // Tailwind v4 for @jovi/ui/web/styles.css (B341); the theme and classes live in packages/ui.
  plugins: [
    tailwindcss(),
    react(),
    devConfigFromRootEnv(new URL("../..", import.meta.url).pathname),
  ],
  envPrefix: "JOVI_BUILD_ONLY_",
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
