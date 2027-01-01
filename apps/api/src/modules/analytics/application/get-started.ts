// Get started checklist (B329): the owner's first-run steps and its Hide. The database decides
// each step from data; null means not a member now.
// Spec: agent-os/specs/2026-12-22-1329-get-started
import type { GetStarted, GetStartedSteps } from "@jovi/shared";
import type { GetStartedRepo } from "./ports";

export const getGetStarted =
  ({ getStarted }: { getStarted: GetStartedRepo }) =>
  (userId: string, businessId: string, steps?: GetStartedSteps): Promise<GetStarted | null> => {
    if (steps === "with_address") return getStarted.readWithAddress(userId, businessId);
    if (steps === "needed") return getStarted.readNeeded(userId, businessId);
    return getStarted.read(userId, businessId);
  };

export const hideGetStarted =
  ({ getStarted }: { getStarted: GetStartedRepo }) =>
  (userId: string, businessId: string): Promise<GetStarted | null> =>
    getStarted.hide(userId, businessId);

export const confirmGetStartedSetup =
  ({ getStarted }: { getStarted: GetStartedRepo }) =>
  (userId: string, businessId: string): Promise<GetStarted | null> =>
    getStarted.confirmSetup(userId, businessId);
