// CI gate for the phone app's size (B445): the PR's `expo export` against its base's, made on the
// same machine. A platform more than 10% bigger fails, unless the PR body has a line
// `Bundle-size: <reason>`. Small steps add up unseen, so there is a fixed limit too (B515): raising
// it needs the same line.
// CLI: node scripts/phone-bundle.mjs <base export> <PR export> <base's limit file>, run from the
// repo's root, with the PR body in PR_BODY.
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PLATFORMS = ["ios", "android"];
const LIMIT_FILE = "apps/mobile/bundle-limit.json";

/** Bytes per platform of an `expo export` folder: the JS bundle plus its assets. {} if none. */
export function measure(folder) {
  // Written last, so a failed export has none.
  const file = join(folder, "metadata.json");
  if (!existsSync(file)) return {};
  const { fileMetadata } = JSON.parse(readFileSync(file, "utf8"));
  return Object.fromEntries(
    Object.entries(fileMetadata).map(([platform, { bundle, assets }]) => {
      const paths = new Set([bundle, ...assets.map((asset) => asset.path)]);
      return [
        platform,
        [...paths].reduce((sum, path) => sum + statSync(join(folder, path)).size, 0),
      ];
    }),
  );
}

/** `maxBytes` of a limit file, or undefined when the file is missing or broken. */
function readLimit(file) {
  if (!existsSync(file)) return undefined;
  try {
    const maxBytes = JSON.parse(readFileSync(file, "utf8"))?.maxBytes;
    return Number.isSafeInteger(maxBytes) && maxBytes > 0 ? maxBytes : undefined;
  } catch {
    return undefined;
  }
}

/** One row per platform. Integers only: exactly 10% bigger passes, no rounding at the edge. */
function compare(base, head, limit) {
  return PLATFORMS.map((platform) => {
    const before = base[platform];
    const after = head[platform];
    const row = { platform, before, after, limit };
    if (!after) return { ...row, problems: ["not built"] };
    const problems = [];
    if (!before) problems.push("no base");
    else if (after * 10 > before * 11) problems.push("too big");
    // Two PRs can each fit and pass the limit together: the next PR did not cause it.
    if (after > limit) problems.push(after <= before ? "base over limit" : "over limit");
    return { ...row, problems };
  });
}

/** The reason after `Bundle-size:` on its own line of the PR body, or undefined. */
function reasonFrom(body) {
  const text = body.replace(/<!--[\s\S]*?-->/g, "");
  const reason = text.match(/^Bundle-size:[^\S\r\n]*(\S.*?)\s*$/m)?.[1];
  // The placeholder may still be in the backticks of the text it was copied from.
  return reason?.replaceAll("`", "") === "<reason>" ? undefined : reason;
}

function table(rows) {
  const size = (bytes) => (bytes ? `${(bytes / 1e6).toFixed(2)} MB` : "-");
  const change = ({ before, after }) => {
    if (!before || !after) return "-";
    // `|| 0`: a few bytes less is 0.0%, not -0.0%.
    const percent = Math.round(((after - before) / before) * 1000) / 10 || 0;
    return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
  };
  const left = ({ after, limit }) =>
    after && limit ? `${((limit - after) / 1e6).toFixed(2)} MB` : "-";
  const result = ({ problems }) => problems.join(", ") || "ok";
  return [
    "| Platform | Base | This PR | Change | Result | Limit | Left |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.platform} | ${size(row.before)} | ${size(row.after)} | ${change(row)} | ${result(row)} | ${size(row.limit)} | ${left(row)} |`,
    ),
  ].join("\n");
}

const HOW_TO_ALLOW =
  "If it is meant to be, add a line `Bundle-size: <reason>` to the PR body and re-run this job.";

const inBytes = (count) => `${count.toLocaleString("en-US")} bytes`;

/** What to tell the person, as GitHub shows it on the PR. Undefined when all is well. */
function verdict(rows, { limit, baseLimit, reason }) {
  const named = (problem) =>
    rows
      .filter((row) => row.problems.includes(problem))
      .map((row) => row.platform)
      .join(", ");
  // A line in the PR body does not let these through.
  const blockers = [
    named("not built") && `No phone bundle for ${named("not built")} in the PR's export.`,
    !limit && `${LIMIT_FILE} is missing or broken: it needs { "maxBytes": <whole number> }.`,
    named("over limit") &&
      `The phone bundle is over the fixed limit of ${inBytes(limit)} (${named("over limit")}). ` +
        `Cut something, or raise \`maxBytes\` in ${LIMIT_FILE} and add a line ` +
        "`Bundle-size: <reason>` to the PR body.",
  ].filter(Boolean);
  const needReason = [
    named("too big") && `The phone bundle is more than 10% bigger (${named("too big")}).`,
    named("no base") && `The base has no phone bundle to compare with (${named("no base")}).`,
    limit > baseLimit &&
      `This PR raises \`maxBytes\` from ${inBytes(baseLimit)} to ${inBytes(limit)}.`,
  ].filter(Boolean);
  const notes = [
    named("base over limit") &&
      `The base is already over the fixed limit of ${inBytes(limit)} (${named("base over limit")}).`,
  ].filter(Boolean);
  if (needReason.length > 0) {
    (reason ? notes : blockers).push(
      ...needReason,
      reason ? `Let through by the PR body: ${reason}` : HOW_TO_ALLOW,
    );
  }
  if (blockers.length > 0) return { level: "error", text: blockers.join(" ") };
  return notes.length > 0 ? { level: "warning", text: notes.join(" ") } : undefined;
}

function main([baseFolder, headFolder, baseLimitFile]) {
  if (!baseFolder || !headFolder || !baseLimitFile) {
    console.error(
      "Usage: node scripts/phone-bundle.mjs <base export> <PR export> <base's limit file>",
    );
    return 2;
  }
  const limit = readLimit(LIMIT_FILE);
  const rows = compare(measure(baseFolder), measure(headFolder), limit);
  const result = verdict(rows, {
    limit,
    // None before B515: then there is nothing to compare with.
    baseLimit: readLimit(baseLimitFile),
    reason: reasonFrom(process.env.PR_BODY ?? ""),
  });
  const report = `### Phone bundle\n\n${table(rows)}\n${result ? `\n${result.text}\n` : ""}`;
  process.stdout.write(`${report}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  if (result) {
    // GitHub decodes %25 in an annotation back to %.
    process.stdout.write(`::${result.level}::${result.text.replaceAll("%", "%25")}\n`);
  }
  return result?.level === "error" ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
