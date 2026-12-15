// Where the seed may write: a local database, or a remote one only when LOAD_ALLOW_REMOTE_SEED=dev.
// Load tests run against local or dev only, never a pilot business (scale-1000.md).

const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Is this database url allowed for the seed? The reason never holds the url (it may have a password).
 * @param {string} url
 * @param {Record<string, string | undefined>} env
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function checkTarget(url, env) {
  let hosts;
  try {
    const parsed = new URL(url);
    const named = [...parsed.searchParams.getAll("host"), decodeURIComponent(parsed.hostname)];
    // No host anywhere: psql falls back to PGHOST, then the local socket.
    hosts = named
      .flatMap((host) => host.split(","))
      .filter(Boolean)
      .concat(named.some(Boolean) ? [] : [env.PGHOST ?? "localhost"]);
  } catch {
    return { ok: false, reason: "The database url is not a valid postgres url." };
  }
  const remote = hosts.filter((host) => !host.startsWith("/") && !localHosts.has(host));
  if (remote.length === 0) return { ok: true };
  if (env.LOAD_ALLOW_REMOTE_SEED === "dev") return { ok: true };
  return {
    ok: false,
    reason: `The seed writes only to a local database, not ${remote.join(", ")}. For the dev database set LOAD_ALLOW_REMOTE_SEED=dev; never a pilot business.`,
  };
}
