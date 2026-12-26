// The business's saved tax rate (B487): what the Tax field of a new job, estimate or close starts with.
// Moved down from estimates (B719). Not `getBusinessDetails`: a tech who closes a job can't read that.
import { getBusinessTaxRate, isGoneCode, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

/** null: none saved, or not theirs to read. */
async function readTaxRate(businessId: string): Promise<number | null> {
  const answer = await getApi().call(getBusinessTaxRate, { params: { businessId } });
  if (!answer.ok && isGoneCode(answer.error.code)) return null;
  return valueOrThrow(answer).taxBasisPoints;
}

/** Not under "jobs": a job action never changes it. */
export const taxRateQuery = (businessId: string) => ({
  queryKey: ["tax-rate", businessId] as const,
  queryFn: () => readTaxRate(businessId),
  staleTime: 0,
  gcTime: 0,
});
