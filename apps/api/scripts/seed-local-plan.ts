// Demo people and the local-only guard for `pnpm local:seed` (seed-local.ts).
// The phones and code must match auth.sms.test_otp in supabase/config.jsonc.

export const demo = {
  code: "123456",
  business: {
    id: "5eed0000-0000-4000-8000-000000000001",
    name: "Demo Home Services",
    timeZone: "America/New_York",
    techPercent: 35,
  },
  owner: { phone: "+15555550100", name: "Demo Owner" },
  tech: { phone: "+15555550101", name: "Demo Tech" },
} as const;

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

// No query string: postgres.js lets `?host=` override the url's host, which would pass this check
const isLocal = (url: string) => {
  try {
    const parsed = new URL(url);
    return LOCAL_HOSTS.has(parsed.hostname) && parsed.search === "";
  } catch {
    return false;
  }
};

/** Why the seed must not run against these settings, or null. Never seeds a hosted project. */
export function checkLocalTarget(target: {
  supabaseUrl: string;
  databaseUrl: string;
  key: string | undefined;
}): string | null {
  if (!isLocal(target.supabaseUrl)) return "SUPABASE_URL must be a local address (127.0.0.1)";
  if (!isLocal(target.databaseUrl)) return "DATABASE_URL must be a local address (127.0.0.1)";
  if (!target.key) return "Set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example)";
  return null;
}
