// "Nice work" (B867): what both apps need around it. Spec: agent-os/specs/2026-12-27-1520-nice-work
import { codeOf, isGoneCode } from "./contract/api-failure";

/** The job has other thanks by now, or can't get one: read it again, trying again won't help. */
export function thanksChanged(error: unknown): boolean {
  const code = codeOf(error);
  return isGoneCode(code) || code === "already_thanked" || code === "not_thankable";
}
