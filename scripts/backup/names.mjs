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

const FULL = new RegExp(
  `^(?:${FULL_KINDS.join("|")})/(\\d{4})(\\d\\d)(\\d\\d)T(\\d\\d)(\\d\\d)(\\d\\d)Z\\.tar\\.gz$`,
);

/** The newest full backup. Throws when there is none or it is older than `maxHours`. */
export function newestFull(names, now, maxHours) {
  const found = names
    .map((name) => {
      const parts = name.match(FULL)?.slice(1).map(Number);
      if (!parts) return undefined;
      const [year, month, ...rest] = parts;
      return { name, at: Date.UTC(year, month - 1, ...rest) };
    })
    .filter(Boolean)
    .sort((a, b) => b.at - a.at)[0];
  if (!found) throw new Error("no database backup in the bucket");
  const hours = (now.getTime() - found.at) / 3_600_000;
  if (hours > maxHours) {
    throw new Error(`the newest backup is ${Math.floor(hours)} hours old (limit ${maxHours})`);
  }
  return found.name;
}
