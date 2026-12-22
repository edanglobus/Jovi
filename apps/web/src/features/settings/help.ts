// Help in words (B328): the questions of this person, and what happened to their feedback. The steps
// and the question list are shared with the phone (@jovi/shared).
// Spec: agent-os/specs/2026-12-22-2308-help-screens
import { type FeedbackState, INVITE_DAYS } from "@jovi/shared";
import { t } from "../../i18n";

/** The browser without the words every browser starts with. */
export const browserName = (userAgent: string): string => userAgent.replace(/^Mozilla\/5\.0 /, "");

export function feedbackError({ step, over }: FeedbackState): string | undefined {
  switch (step) {
    case "too_long":
      return t("settings.help.tooLong", { count: over });
    case "limited":
      return t("settings.help.limited");
    case "unknown":
      return t("settings.help.unknown");
    case "failed":
      return t("settings.help.failed");
    default:
      return undefined;
  }
}

/** The numbers an answer names. */
export const ANSWER_PARAMS = { days: INVITE_DAYS };
