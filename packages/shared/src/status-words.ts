// One word and one dot per job status, for both apps and the Excel export (B481), and the note of a
// job that needs the owner because of its time (B482).
// Spec: agent-os/specs/2026-12-23-1331-one-status-word
import type { JobStatus } from "./contract/jobs";
import type { TextEntry } from "./i18n/translator";

/** Both apps spread these into their `en.ts`; no other key names a job's status. */
export const statusTexts = {
  "status.needs_tech": "Needs a tech",
  "status.accepted": "Accepted",
  "status.on_the_way": "On the way",
  "status.arrived": "Arrived",
  "status.done": "Done",
  "status.canceled": "Canceled",
  "status.on_the_way_for": "On the way for {time}",
} satisfies Record<string, TextEntry>;

export type StatusWord = "needs_tech" | Exclude<JobStatus, "new" | "offered">;

/** The last part of the status's text key: ``t(`status.${statusWord(job.status)}`)``. */
export const statusWord = (status: JobStatus): StatusWord =>
  status === "new" || status === "offered" ? "needs_tech" : status;

/** The look of the Badge's dot. */
export interface StatusDot {
  tone: "success" | "warning" | "error" | "info" | "neutral";
  /** A ring, not a full dot. */
  hollow?: true;
}

const DOTS: Record<StatusWord, StatusDot> = {
  needs_tech: { tone: "warning" },
  accepted: { tone: "neutral" },
  on_the_way: { tone: "info", hollow: true },
  arrived: { tone: "info" },
  done: { tone: "success" },
  canceled: { tone: "error" },
};

export const statusDot = (status: JobStatus): StatusDot => DOTS[statusWord(status)];

export interface LateNote {
  kind: "late" | "on_the_way";
  /** What the time counts from. */
  since: string;
}

/**
 * What a job with `lateSince` says. The API sets it after a long drive too, so before the start it
 * is not late, only on the way. After it, late counts from the start, never from the drive.
 */
export function lateNote(
  job: { status: JobStatus; start: string; lateSince: string | null },
  now: Date,
): LateNote | null {
  const { status, start, lateSince } = job;
  if (lateSince === null) return null;
  const startAt = Date.parse(start);
  if (status === "on_the_way" && startAt > now.getTime()) {
    return { kind: "on_the_way", since: lateSince };
  }
  return { kind: "late", since: startAt > Date.parse(lateSince) ? start : lateSince };
}
