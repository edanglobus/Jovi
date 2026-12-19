// Folder structure rules that lint can't see. Used by lefthook and CI.
// See agent-os/standards/global/folder-structure.md.
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname } from "node:path";

const files = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

const TOP_LEVEL = new Set([
  ".claude",
  ".github",
  "agent-os",
  "apps",
  "design",
  "infra",
  "packages",
  "scripts",
  "supabase",
]);
const API_SRC = new Set(["platform", "modules", "integrations"]);
const errors = [];

for (const file of files) {
  const parts = file.split("/");
  if (parts.length > 1 && !TOP_LEVEL.has(parts[0])) {
    errors.push(
      `${file}: top-level folder "${parts[0]}" is not allowed. Add it to the standard first.`,
    );
  }

  // apps/api/src only has platform/, modules/, integrations/ and the entry files.
  if (file.startsWith("apps/api/src/") && parts.length > 4 && !API_SRC.has(parts[3])) {
    errors.push(`${file}: apps/api/src/ only holds platform/, modules/, integrations/.`);
  }

  // Inside a module only the hexagon layers: domain/, application/, adapters/<kind>/.
  const inModule = file.match(/^apps\/api\/src\/modules\/[^/]+\/([^/]+)\//);
  if (inModule && !["domain", "application", "adapters"].includes(inModule[1])) {
    errors.push(`${file}: a module holds only domain/, application/, adapters/ and index.ts.`);
  }

  // Loose files at the module root: only the index.ts door.
  const moduleRoot = file.match(/^apps\/api\/src\/modules\/[^/]+\/([^/]+)$/);
  if (moduleRoot && !["index.ts", "AGENTS.md", "README.md"].includes(moduleRoot[1])) {
    errors.push(`${file}: a module root holds only index.ts. Put code in a layer folder.`);
  }

  // Every module, integration, feature and package has an index.ts door.
  const door = file.match(
    /^(apps\/api\/src\/(?:modules|integrations)\/[^/]+|apps\/(?:mobile|web)\/src\/features\/[^/]+|packages\/[^/]+\/src)\//,
  )?.[1];
  if (door && !existsSync(`${door}/index.ts`) && !existsSync(`${door}/index.tsx`)) {
    errors.push(`${door}: missing index.ts (the public door).`);
  }

  // Routes folder holds route files only: no components or hooks next to them.
  if (/^apps\/(?:mobile\/src\/app|web\/src\/routes)\/.*\/(components|hooks|utils)\//.test(file)) {
    errors.push(`${file}: keep components and hooks in src/features/, not in the routes folder.`);
  }

  // Tests sit next to the code they test, not in __tests__ folders.
  if (file.includes("/__tests__/")) {
    errors.push(`${file}: put tests next to the code as *.test.ts, not in __tests__/.`);
  }

  // A test needs its code file (or a door) in the same folder. x.db.test.ts and x.dom.test.tsx test x.ts(x) too.
  const tested = file.match(/^(.+?)(?:\.(?:db|dom))?\.test\.(tsx?)$/);
  if (tested && !existsSync(`${tested[1]}.ts`) && !existsSync(`${tested[1]}.tsx`)) {
    if (!existsSync(`${dirname(file)}/index.ts`)) {
      errors.push(`${file}: no matching source file next to it.`);
    }
  }
}

const unique = [...new Set(errors)];
if (unique.length > 0) {
  console.error(unique.map((e) => `- ${e}`).join("\n"));
  process.exit(1);
}
