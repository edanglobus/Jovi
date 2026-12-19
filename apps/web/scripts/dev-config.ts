// Dev server only: answers /config.json from the repo's root .env, so `pnpm local:*` needs one
// settings file for the API, the phone app and the web. Builds still ship public/config.json
// (one build for every environment, ADR 0016); `vite build` never runs this.
import { loadEnv, type Plugin } from "vite";

const PREFIX = "EXPO_PUBLIC_";

/**
 * The public EXPO_PUBLIC_* values, or null when .env sets none (then public/config.json).
 * The API url becomes the dev server's own origin: the API sends no CORS headers, so the dev
 * server forwards /v1 to it (vite.config.ts). The phone app keeps the .env url.
 */
export function devConfig(
  env: Record<string, string>,
  webOrigin: string,
): Record<string, string> | null {
  if (!env.EXPO_PUBLIC_APP_ENV) return null;
  // By prefix: vite.config can't load @jovi/shared (TS source). The web refuses unknown names,
  // and the test below keeps .env.example's names equal to the app config keys
  const config = Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith(PREFIX)));
  return { ...config, EXPO_PUBLIC_API_URL: webOrigin };
}

export function devConfigFromRootEnv(rootDir: string): Plugin {
  return {
    name: "jovi-dev-config",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/config.json", (req, res, next) => {
        // Read on each request: a changed .env shows on the next reload
        const origin = `http://${req.headers.host ?? "localhost:5173"}`;
        const config = devConfig(loadEnv("development", rootDir, PREFIX), origin);
        if (!config) return next();
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        res.end(JSON.stringify(config));
      });
    },
  };
}
