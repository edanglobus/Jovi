// How much the database backups download from Supabase in a month. Past the quota Supabase bills or,
// with its spend cap on, blocks: then the app is down too (infra/README.md Backups).
import { takenSince } from "./names.mjs";

const WARN_GB = 50; // half of what moves us to point-in-time recovery (B406)
const DAYS = 30;

/** One log line; `::warning::` from half the limit on. An alert reads it (B403). */
export function downloadNote(databaseBytes, names, now) {
  // The size on disk, so a little more than what a dump sends.
  const runs = takenSince(names, new Date(now.getTime() - DAYS * 86_400_000), now);
  const gb = (databaseBytes * runs) / 1e9;
  const line = `backup download: about ${gb.toFixed(1)} GB in ${DAYS} days (${runs} backups)`;
  return gb < WARN_GB ? line : `::warning::${line}, plan for point-in-time recovery (B406)`;
}
