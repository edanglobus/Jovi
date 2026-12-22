// Names of backup objects. The part before the first slash decides how long a copy is kept
// (keep_days in infra/terraform/modules/backup).

/** Kinds that hold the whole database with personal data, so a real restore can use them. */
export const FULL_KINDS = ["frequent", "daily", "release"];

/** 20261222T093015Z: sorts by time and has no colons (Windows can save it). */
const stamp = (at) => at.toISOString().replace(/[-:]|\.\d+/g, "");

export const monthOf = (at) => at.toISOString().slice(0, 7);

export const databaseName = (kind, at) => `${kind}/${stamp(at)}.tar.gz`;
export const monthlyName = (at) => `monthly/${monthOf(at)}.tar.gz`;
export const codeName = (at) => `code/${stamp(at)}.bundle`;

export const marksName = (at) => `marks/${stamp(at)}.json`;

const TIME = "(\\d{4})(\\d\\d)(\\d\\d)T(\\d\\d)(\\d\\d)(\\d\\d)Z";
const FULL = new RegExp(`^(?:${FULL_KINDS.join("|")})/${TIME}\\.tar\\.gz$`);
const MARKS = new RegExp(`^marks/${TIME}\\.json$`);

/** The names that match and are not from the future, with their time. */
const timed = (pattern, names, now) =>
  names
    .map((name) => {
      const parts = name.match(pattern)?.slice(1).map(Number);
      if (!parts) return undefined;
      const [year, month, ...rest] = parts;
      return { name, at: Date.UTC(year, month - 1, ...rest) };
    })
    .filter((item) => item && item.at <= now.getTime());

/**
 * The newest name that matches. Throws when there is none or it is older than `maxHours`. A name from
 * the future does not count: it would hide the real ones.
 */
function newest(what, pattern, names, now, maxHours) {
  const found = timed(pattern, names, now).sort((a, b) => b.at - a.at)[0];
  if (!found) throw new Error(`no ${what} in the bucket`);
  const hours = (now.getTime() - found.at) / 3_600_000;
  if (hours > maxHours) {
    throw new Error(`the newest ${what} is ${Math.floor(hours)} hours old (limit ${maxHours})`);
  }
  return found.name;
}

/** How many full backups were made from `since` until `now`. */
export const takenSince = (names, since, now) =>
  timed(FULL, names, now).filter(({ at }) => at >= since.getTime()).length;

export const newestFull = (names, now, maxHours) =>
  newest("database backup", FULL, names, now, maxHours);
export const newestMarks = (names, now, maxHours) =>
  newest("marks list", MARKS, names, now, maxHours);
