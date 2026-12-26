// The business's saved tax rate (B597): what the Tax field of a new job, estimate or close starts with.
// Moved down from estimates (B720).
import { type ApiClient, getBusinessTaxRate } from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { FRESH, orNull } from "./priced-read";

/** null: none saved, or not theirs to read. The person is in the key: another one on this phone reads again. */
export const savedRateOptions = (
  call: ApiClient["call"],
  { userId, businessId }: { userId: string; businessId: string },
) =>
  queryOptions({
    queryKey: ["taxRate", userId, businessId],
    queryFn: () =>
      call(getBusinessTaxRate, { params: { businessId } }).then((answer) =>
        orNull(answer, ({ taxBasisPoints }) => taxBasisPoints),
      ),
    ...FRESH,
  });
