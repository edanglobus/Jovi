// The business's saved tax rate (B487): what the Tax field of a new job, estimate or close starts with.
// Moved down from estimates (B719). Not `getBusinessDetails`: a tech who closes a job can't read that.
import {
  getBusinessTaxRate,
  orRefused,
  type Refused,
  unlessRefused,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

type TaxRateRead = number | null | Refused;

const readTaxRate = (businessId: string): Promise<TaxRateRead> =>
  orRefused(async () => {
    const answer = await getApi().call(getBusinessTaxRate, { params: { businessId } });
    return valueOrThrow(answer).taxBasisPoints;
  });

/** null: none saved, or not theirs to read. Not under "jobs": a job action never changes it. */
export const taxRateQuery = (businessId: string) => ({
  queryKey: ["tax-rate", businessId] as const,
  queryFn: () => readTaxRate(businessId),
  staleTime: 0,
  gcTime: 0,
  select: (read: TaxRateRead): number | null => unlessRefused(read) ?? null,
});

/** The same read, with a refusal told apart from "none saved" (B745). */
export const taxRateReadQuery = (businessId: string) => ({
  ...taxRateQuery(businessId),
  select: (read: TaxRateRead) => read,
});
