// Who is free at a time before the job exists (B499). Only shown: sendOffers and assignJob decide.
// Spec: agent-os/specs/2026-12-23-2115-who-is-free-later
import type { TechFreeAt } from "@jovi/shared";
import type { FreeAtRepo, TimeAsked } from "./ports";

export const listTechsFreeAt =
  ({ freeAt }: { freeAt: FreeAtRepo }) =>
  (userId: string, asked: TimeAsked): Promise<TechFreeAt[]> =>
    freeAt.list(userId, asked);
