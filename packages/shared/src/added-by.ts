// Who added a job in the field (B438). Only a job a tech added starts accepted; the office's start at new.
// Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by
import type { JobDetail } from "./contract/jobs";

/** The tech who added this job, and when; null for a job the office made. */
export function addedByTech(
  timeline: JobDetail["timeline"],
): { name: string | null; at: string } | null {
  const first = timeline[0];
  if (!first || first.fromStatus !== null || first.toStatus !== "accepted") return null;
  return { name: first.byName, at: first.at };
}
