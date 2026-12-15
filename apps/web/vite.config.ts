import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Static single page app. No env baked in: settings come from /config.json at startup.
export default defineConfig({
  plugins: [react()],
  envPrefix: "JOVI_BUILD_ONLY_",
  // B118: the remembered session cookie is first-party only on the web's own origin, so the dev
  // server forwards these routes to the local API. Hosted: the web's host does it (B107).
  // 8080 is the API's PORT in .env.example; change both together (config.test.ts checks it).
  server: { proxy: { "/auth/web-session": "http://localhost:8080" } },
});
