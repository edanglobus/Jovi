// Good customers who went quiet (B464). The database picks and orders them.
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
import type { CallAgain, Result } from "@jovi/shared";
import type { ReturningCustomersRepo } from "./ports";

export const listCallAgain =
  ({ returningSums }: { returningSums: Pick<ReturningCustomersRepo, "callAgain"> }) =>
  (userId: string, businessId: string): Promise<Result<CallAgain, "not_found">> =>
    returningSums.callAgain(userId, businessId);
