// The notice on Today when the token left some businesses out (B154, design
// today-businesses-left-out-banner). Spec: agent-os/specs/2026-12-19-0215-businesses-left-out
import { t } from "../../i18n";

export interface LeftOutNotice {
  title: string;
  body: string;
}

/** The words to show, or null when no business was left out. Display only. */
export const leftOutNotice = (truncated: boolean): LeftOutNotice | null =>
  truncated ? { title: t("shell.leftOut.title"), body: t("shell.leftOut.body") } : null;
