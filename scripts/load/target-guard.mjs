// Where the seed may write: a local database, or a remote one only when LOAD_ALLOW_REMOTE_SEED=dev.
// Where k6 may send tokens: only a base url listed in LOAD_ALLOWED_BASE_URLS.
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
  // hostaddr and service (in the url or as PGHOSTADDR, PGSERVICE) send psql to a host we can't see.
  const hidden = [];
  try {
    const parsed = new URL(url);
    const named = [...parsed.searchParams.getAll("host"), decodeURIComponent(parsed.hostname)];
    // No host anywhere: psql falls back to PGHOST, then the local socket.
    hosts = named
      .flatMap((host) => host.split(","))
      .filter(Boolean)
      .concat(named.some(Boolean) ? [] : [env.PGHOST ?? "localhost"]);
    for (const key of ["hostaddr", "service"]) {
      if (parsed.searchParams.has(key)) hidden.push(`${key}=`);
    }
  } catch {
    return { ok: false, reason: "The database url is not a valid postgres url." };
  }
  for (const key of ["PGHOSTADDR", "PGSERVICE"]) if (env[key]) hidden.push(key);
  const remote = hosts
    .filter((host) => !host.startsWith("/") && !localHosts.has(host))
    .concat(hidden);
  if (remote.length === 0) return { ok: true };
  if (env.LOAD_ALLOW_REMOTE_SEED === "dev") return { ok: true };
  return {
    ok: false,
    reason: `The seed writes only to a local database, not ${remote.join(", ")}. For the dev database set LOAD_ALLOW_REMOTE_SEED=dev; never a pilot business.`,
  };
}

/**
 * Is this base url one the load environment allows? Its tokens are signed with the load key, so
 * a typo or a stranger's url must never get them. Compares origins (scheme, host, port).
 * @param {string} baseUrl
 * @param {string | undefined} allowedList LOAD_ALLOWED_BASE_URLS: origins split by commas or spaces
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function checkBaseUrl(baseUrl, allowedList) {
  const allowed = (allowedList ?? "").split(/[\s,]+/).filter(Boolean);
  if (allowed.length === 0) {
    return {
      ok: false,
      reason: "LOAD_ALLOWED_BASE_URLS is not set in the load environment: no base url is allowed.",
    };
  }
  const origin = (text) => {
    try {
      const url = new URL(text);
      return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
    } catch {
      return null;
    }
  };
  const asked = origin(baseUrl);
  if (asked && allowed.map(origin).includes(asked)) return { ok: true };
  return {
    ok: false,
    reason: "The base url is not in LOAD_ALLOWED_BASE_URLS. Add its origin there to test it.",
  };
}
