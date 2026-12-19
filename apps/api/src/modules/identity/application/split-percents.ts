// Change a tech's percent and the business default (B110). Counts for jobs closed after the
// change only: a close saves its own percent on the job.
import { type BusinessSplit, err, type MemberPercent, ok, type Result } from "@jovi/shared";
import type { SplitPercentsRepo } from "./ports";

export type SplitPercentError = "not_found" | "invalid_percent";

export const setMemberPercent =
  ({ percents }: { percents: SplitPercentsRepo }) =>
  async (
    userId: string,
    businessId: string,
    memberId: string,
    techPercent: number | null,
  ): Promise<Result<{ member: MemberPercent }, SplitPercentError>> => {
    const answer = await percents.setMemberPercent(userId, businessId, memberId, techPercent);
    if (answer.outcome === "changed") return ok({ member: answer.member });
    return err(answer.outcome);
  };

export const setBusinessSplit =
  ({ percents }: { percents: SplitPercentsRepo }) =>
  async (
    userId: string,
    businessId: string,
    defaultTechPercent: number,
  ): Promise<Result<{ split: BusinessSplit }, SplitPercentError>> => {
    const answer = await percents.setBusinessSplit(userId, businessId, defaultTechPercent);
    if (answer.outcome === "changed") return ok({ split: answer.split });
    return err(answer.outcome);
  };

/** Reads the business default percent (B254). */
export const getBusinessSplit =
  ({ percents }: { percents: SplitPercentsRepo }) =>
  async (
    userId: string,
    businessId: string,
  ): Promise<Result<{ split: BusinessSplit }, "not_found">> => {
    const answer = await percents.readBusinessSplit(userId, businessId);
    if (answer.outcome === "found") return ok({ split: answer.split });
    return err(answer.outcome);
  };
