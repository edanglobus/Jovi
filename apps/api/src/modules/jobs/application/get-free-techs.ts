// Who is free for one job's time (B145). Overlap, free times and order live in jobs.free_techs.
import type { FreeTechs } from "@jovi/shared";
import type { FreeTechsRepo } from "./ports";

export const getFreeTechs =
  ({ freeTechs }: { freeTechs: FreeTechsRepo }) =>
  (userId: string, businessId: string, jobId: string): Promise<FreeTechs | null> =>
    freeTechs.read(userId, businessId, jobId);
