// `pnpm contract`: writes the contract in @jovi/shared to apps/api/openapi.json.
// A test fails when the committed file is out of date (src/platform/http/docs.test.ts).
import { writeFileSync } from "node:fs";
import { apiRoutes, buildOpenApi, contractProblems } from "@jovi/shared";

const problems = contractProblems(apiRoutes);
if (problems.length > 0) {
  console.error(problems.map((problem) => `- ${problem}`).join("\n"));
  process.exit(1);
}
const file = new URL("../openapi.json", import.meta.url);
writeFileSync(file, `${JSON.stringify(buildOpenApi(apiRoutes), null, 2)}\n`);
console.warn(`Wrote ${file.pathname} (${apiRoutes.length} routes)`);
