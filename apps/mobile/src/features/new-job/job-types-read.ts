// New job holds the job types 5 minutes: they rarely change (B179). Self-contained like
// zone-read.ts: the shell door pulls in expo, which vitest can't load.
// Spec: agent-os/specs/2026-12-19-0200-cheap-reads
import { HELD_READ_MS } from "@jovi/shared";

export const jobTypesOptions = (businessId: string) => ({
  queryKey: ["jobTypes", businessId] as const,
  staleTime: HELD_READ_MS,
});
