// The owner reads each live job type's tech percent (B298). Split percents are owner only
// (product-spec 8.6), so this is not in listJobTypes.
import type { JobTypePercent } from "@jovi/shared";
import type { JobTypePercents } from "./ports";

export const listJobTypePercents =
  ({ jobTypes }: { jobTypes: Pick<JobTypePercents, "percents"> }) =>
  async (
    userId: string,
    input: { businessId: string },
  ): Promise<{ percents: JobTypePercent[] }> => ({
    percents: await jobTypes.percents(userId, input.businessId),
  });
