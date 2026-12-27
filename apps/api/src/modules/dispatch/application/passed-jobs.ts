// Put a job accepted by link in your own business (B661, ADR 0026). The database decides who and when.
// The code stays here, only its hash goes on: never log it.
// Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md)
import type { TakePassedJob } from "@jovi/shared";
import type { LinkOnce, PassedJobsRepo } from "./ports";

export interface PassedJobsDeps {
  passes: PassedJobsRepo;
  hashToken: (token: string) => string;
}

export const passedJobs = ({ passes, hashToken }: PassedJobsDeps) => ({
  look: (userId: string, code: string) => passes.look(userId, hashToken(code)),
  take: (userId: string, { businessId, code }: TakePassedJob, once: LinkOnce) =>
    passes.take(userId, { businessId, codeHash: hashToken(code) }, once),
});
export type PassedJobs = ReturnType<typeof passedJobs>;
