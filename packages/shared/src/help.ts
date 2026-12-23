// The help screens of both apps (B328): which questions show, and the version and device sent with
// feedback.
// Spec: agent-os/specs/2026-12-22-2308-help-screens
import { feedbackLimits } from "./contract/support";
import type { BusinessActions, PermissionKey } from "./permissions";

export type HelpQuestion = "invite" | "split" | "settle" | "estimate" | "export" | "offline";

const QUESTIONS: { key: HelpQuestion; needs?: PermissionKey; webOnly?: true }[] = [
  { key: "invite", needs: "team.manage" },
  { key: "split" },
  { key: "settle", needs: "settlement.manage" },
  // The phone has no estimate screens yet (B485).
  { key: "estimate", needs: "job.close", webOnly: true },
  { key: "export", needs: "export.run", webOnly: true },
  { key: "offline" },
];

/** The questions to show, in order. Display only: an action held in any business counts. */
export function helpQuestions(app: "phone" | "web", businesses: BusinessActions): HelpQuestion[] {
  const held = new Set<string>(Object.values(businesses).flat());
  return QUESTIONS.filter(
    ({ needs, webOnly }) => (app === "web" || !webOnly) && (!needs || held.has(needs)),
  ).map(({ key }) => key);
}

/** "1.0.0 (42)": the build is a store build number or a short commit; none: "1.0.0". */
export const versionText = (version: string, build: string | null): string =>
  build ? `${version} (${build})` : version;

/** The same as the feedback contract takes it: "1.0.0+42". */
export const versionToSend = (version: string, build: string | null): string =>
  (build ? `${version}+${build}` : version)
    .replace(/[^0-9A-Za-z.+-]|^[.+-]+/g, "")
    .slice(0, feedbackLimits.appVersionMaxChars) || "unknown";

/** The phone or browser on one line, no longer than the contract takes. */
export const cleanDevice = (device: string): string =>
  device
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the contract refuses them
    .replace(/[\s\u0000-\u001F\u007F-\u009F]+/g, " ")
    .trim()
    .slice(0, feedbackLimits.deviceMaxChars)
    .trim() || "unknown";
