// CI gate for the phone app's size (B445): the PR's `expo export` against its base's, made on the
// same machine. A platform more than 10% bigger fails, unless the PR body has a line
// `Bundle-size: <reason>`.
// CLI: node scripts/phone-bundle.mjs <base export> <PR export>, with the PR body in PR_BODY.
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PLATFORMS = ["ios", "android"];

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

/** One row per platform. Integers only: exactly 10% bigger passes, no rounding at the edge. */
function compare(base, head) {
  return PLATFORMS.map((platform) => {
    const before = base[platform];
    const after = head[platform];
    const status = !after
      ? "not built"
      : !before
        ? "no base"
        : after * 10 > before * 11
          ? "too big"
          : "ok";
    return { platform, before, after, status };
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
  return [
    "| Platform | Base | This PR | Change | Result |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.platform} | ${size(row.before)} | ${size(row.after)} | ${change(row)} | ${row.status} |`,
    ),
  ].join("\n");
}

const HOW_TO_ALLOW =
  "If it is meant to be, add a line `Bundle-size: <reason>` to the PR body and re-run this job.";

/** What to tell the person, as GitHub shows it on the PR. Undefined when all is well. */
function verdict(rows, reason) {
  const named = (status) =>
    rows
      .filter((row) => row.status === status)
      .map((row) => row.platform)
      .join(", ");
  if (named("not built")) {
    return {
      level: "error",
      text: `No phone bundle for ${named("not built")} in the PR's export.`,
    };
  }
  const problems = [
    named("too big") && `The phone bundle is more than 10% bigger (${named("too big")}).`,
    named("no base") && `The base has no phone bundle to compare with (${named("no base")}).`,
  ].filter(Boolean);
  if (problems.length === 0) return undefined;
  return reason
    ? { level: "warning", text: `${problems.join(" ")} Let through by the PR body: ${reason}` }
    : { level: "error", text: `${problems.join(" ")} ${HOW_TO_ALLOW}` };
}

function main([baseFolder, headFolder]) {
  if (!baseFolder || !headFolder) {
    console.error("Usage: node scripts/phone-bundle.mjs <base export> <PR export>");
    return 2;
  }
  const rows = compare(measure(baseFolder), measure(headFolder));
  const result = verdict(rows, reasonFrom(process.env.PR_BODY ?? ""));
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
