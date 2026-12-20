// New job holds the job types 5 minutes: they rarely change (B179). Kept in its own file, like
// zone-read.ts, so vitest can test it without the shell door (which pulls in expo).
// Spec: agent-os/specs/2026-12-19-0200-cheap-reads
import { HELD_READ_MS } from "@jovi/shared";

export const jobTypesOptions = (businessId: string) => ({
  queryKey: ["jobTypes", businessId] as const,
  staleTime: HELD_READ_MS,
});
