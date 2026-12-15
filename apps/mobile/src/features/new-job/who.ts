// Who gets it on New job (B79): which rows show, which one is chosen, and the button's words.
// Spec: agent-os/specs/2026-12-15-0549-who-gets-it
import { t } from "../../i18n";
import { whoGetsIt } from "./assign";
import type { NewJobDraft, Who } from "./form";

export type { Who } from "./form";

/** The chosen option; Assign directly without a kept tech falls back to Send to all. */
export const whoOf = (draft: NewJobDraft): Who =>
  draft.who === "assign" && !draft.assignTo ? "all" : draft.who;

/** Picks an option. A kept tech stays, so Assign directly can be chosen again. */
export const withWho = (draft: NewJobDraft, who: Who): NewJobDraft => ({ ...draft, who });

export interface WhoOption {
  id: Who;
  selected: boolean;
  /** Assign directly only: the kept tech. */
  name?: string;
}

/**
 * The rows, in the designed order. None without `job.assign`; Assign directly only with a kept
 * tech (no approved screen picks one); I'll take it only for someone who can take jobs there.
 */
export function whoOptions(input: {
  draft: NewJobDraft;
  canAssign: boolean;
  canAccept: boolean;
}): WhoOption[] {
  if (!input.canAssign) return [];
  const who = whoOf(input.draft);
  const row = (id: Who): WhoOption => ({ id, selected: who === id });
  const kept = whoGetsIt(input.draft);
  return [
    row("all"),
    row("pick"),
    ...(kept ? [{ ...row("assign"), name: kept.name }] : []),
    ...(input.canAccept ? [row("self")] : []),
  ];
}

/** "Send job" for someone who may give the job out; else "Create job" (B12). */
export const sendButtonLabel = (input: { canAssign: boolean; who: Who }): string =>
  input.canAssign ? t("newJob.send") : t("newJob.create");
