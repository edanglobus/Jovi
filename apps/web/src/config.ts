// The web's config, read once at startup from /config.json (standards/global/config.md, ADR 0016).
// Vite would bake env into the build, so each environment serves its own public config.json
// and one build runs everywhere. Same names and schema as the phone app's EXPO_PUBLIC_* values.
import { type AppConfig, appConfigKeys, parseAppConfig } from "@jovi/shared";

export const CONFIG_PATH = "/config.json";

const INVALID = "Web config.json is not valid";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

let loaded: AppConfig | undefined;

/** Fetches and checks config.json; throws one message naming bad keys, never a value. */
export async function loadConfig(fetchFn: Fetch = fetch): Promise<AppConfig> {
  let body: unknown;
  try {
    const response = await fetchFn(CONFIG_PATH, { cache: "no-store" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    body = await response.json();
  } catch (cause) {
    throw new Error(`${INVALID}. Check it is served as a JSON object`, { cause });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new Error(`${INVALID}. Check it is served as a JSON object`);
  }
  // config.json is public: an unknown key may be a secret put there by mistake, so refuse it.
  const known = new Set<string>(appConfigKeys);
  const unknown = Object.keys(body).filter((key) => !known.has(key));
  if (unknown.length > 0) throw new Error(`${INVALID}. Unknown keys: ${unknown.sort().join(", ")}`);
  try {
    loaded = parseAppConfig(body as Record<string, string | undefined>);
  } catch (cause) {
    // parseEnv's message holds names only; keep them, say which file.
    const names = cause instanceof Error ? cause.message.split(": ").slice(1).join(": ") : "";
    throw new Error(`${INVALID}. Check these keys: ${names}`);
  }
  return loaded;
}

/** The config loaded at startup. Pages render only after it loaded (main.tsx). */
export function getConfig(): AppConfig {
  if (!loaded) throw new Error("Web config read before it loaded");
  return loaded;
}
