// The get started card's rules both apps use (B330). The API decides the steps and whether the card
// shows; this only picks the step that gets Start and when the line names the minutes.
// Spec: agent-os/specs/2026-12-22-2301-get-started-card
import type { GetStarted, GetStartedStepKey } from "./contract/analytics";

type Steps = GetStarted["steps"];

/** The step that gets Start: the first open one this person can open, in the API's order. */
export const getStartedNext = (
  steps: Steps,
  canOpen: (key: GetStartedStepKey) => boolean,
): GetStartedStepKey | null => steps.find(({ key, done }) => !done && canOpen(key))?.key ?? null;

/** "about 5 minutes" is the time to the first job (F18): gone once a job was created. */
export const showsMinutes = (steps: Steps): boolean =>
  steps.some(({ key, done }) => key === "create_job" && !done);
