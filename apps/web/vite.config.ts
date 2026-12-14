import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Static single page app. No env baked in: settings come from /config.json at startup.
export default defineConfig({
  plugins: [react()],
  envPrefix: "JOVI_BUILD_ONLY_",
});
