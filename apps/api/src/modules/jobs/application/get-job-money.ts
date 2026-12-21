// A done job's money for Past job (B316). Each cut is that side's saved share less the parts it
// paid, and the business percent is the rest of 100: the phone does no money or percent math (F4).
import { err, type JobMoney, ok, type Result } from "@jovi/shared";
import type { JobMoneyRepo } from "./ports";

export const getJobMoney =
  ({ moneys }: { moneys: JobMoneyRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<JobMoney, "not_found" | "illegal">> => {
    const found = await moneys.view(userId, businessId, jobId);
    if (found.outcome !== "found") return err(found.outcome);
    const { techShareCents, businessShareCents, ...money } = found.money;
    return ok({
      ...money,
      businessPercent: 100 - money.techPercent,
      techCutCents: techShareCents - money.partsByTechCents,
      businessCutCents: businessShareCents - money.partsByBusinessCents,
    });
  };
