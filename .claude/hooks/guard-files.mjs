// PreToolUse(Edit|Write|MultiEdit): protects files agents must not touch by hand.
import { relative } from "node:path";
import { block, readInput, repoRoot, run } from "./lib.mjs";

const input = await readInput();
const file = input.tool_input?.file_path ?? "";
const root = repoRoot(input);
const path = relative(root, file);

if (/(^|\/)\.env(\.|$)/.test(path) && !path.endsWith(".env.example")) {
  block("Blocked: .env files hold secrets. Edit .env.example and tell the person.");
}
if (path.endsWith("pnpm-lock.yaml")) {
  block("Blocked: do not edit the lockfile. Run pnpm add / pnpm install instead.");
}
if (/^apps\/mobile\/(ios|android)\//.test(path)) {
  block("Blocked: ios/ and android/ are generated. Change app.json or a config plugin.");
}
if (/\.tfstate(\.|$)|\.terraform\.lock\.hcl$/.test(path)) {
  block("Blocked: Terraform state and lock files are generated. Use terraform init / plan.");
}
if (/(^|\/)dist\//.test(path)) {
  block("Blocked: dist/ is build output. Change the source.");
}
if (/^supabase\/migrations\/.+\.sql$/.test(path)) {
  const merged = run("git", ["-C", root, "cat-file", "-e", `origin/pre-develop:${path}`]) !== null;
  if (merged) {
    block("Blocked: this migration is already merged. Write a new migration instead.");
  }
}
