// The web's config, read once at startup from /config.json (standards/global/config.md, ADR 0016).
// Vite would bake env into the build, so each environment serves its own public config.json
// and one build runs everywhere. Same names and schema as the phone app's EXPO_PUBLIC_* values.
import { type AppConfig, parseAppConfig } from "@jovi/shared";

export const CONFIG_PATH = "/config.json";

const INVALID = "Web config.json is not valid. Check it is served as a JSON object";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Fetches and checks config.json; throws one message naming bad keys, never a value. */
export async function loadConfig(fetchFn: Fetch = fetch): Promise<AppConfig> {
  let body: unknown;
  try {
    const response = await fetchFn(CONFIG_PATH, { cache: "no-store" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    body = await response.json();
  } catch {
    throw new Error(INVALID);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error(INVALID);
  return parseAppConfig(body as Record<string, string | undefined>);
}
