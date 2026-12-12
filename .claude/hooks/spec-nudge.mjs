// UserPromptSubmit: when the person asks to build something, remind the agent to start
// from a spec and tests (agent-os/README.md).
import { readInput } from "./lib.mjs";

const input = await readInput();
const prompt = (input.prompt ?? "").toLowerCase();
const wantsBuild =
  /\b(build|add|implement|create|feature|fix|change)\b|תבנה|תוסיף|פיצ'ר|תתקן|לממש/.test(prompt);
if (wantsBuild) {
  process.stdout.write(
    "Jovi works spec first, test first. Find the spec in agent-os/specs/ (or run the spec-first skill), get approval, then use the tdd skill.",
  );
}
