// Get started checklist (B329): the owner's 5 first-run steps and its Hide. The database decides
// each step from data; null means not a member now.
// Spec: agent-os/specs/2026-12-22-1329-get-started
import type { GetStarted } from "@jovi/shared";
import type { GetStartedRepo } from "./ports";

export const getGetStarted =
  ({ getStarted }: { getStarted: GetStartedRepo }) =>
  (userId: string, businessId: string, steps?: "needed"): Promise<GetStarted | null> =>
    steps === "needed"
      ? getStarted.readNeeded(userId, businessId)
      : getStarted.read(userId, businessId);

export const hideGetStarted =
  ({ getStarted }: { getStarted: GetStartedRepo }) =>
  (userId: string, businessId: string): Promise<GetStarted | null> =>
    getStarted.hide(userId, businessId);

export const confirmGetStartedSetup =
  ({ getStarted }: { getStarted: GetStartedRepo }) =>
  (userId: string, businessId: string): Promise<GetStarted | null> =>
    getStarted.confirmSetup(userId, businessId);
