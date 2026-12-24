// The business behind the rows (B295, rows since B474): one read, and a save of only the row's field.
import {
  type BusinessDetails,
  getBusinessDetails,
  updateBusinessDetails,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi } from "../../../api";
import type { addressBody } from "../business-details";
import { type SaveAnswer, saveProblem } from "./use-row-form";

const detailsKey = (businessId: string) => ["settings", businessId, "details"] as const;

export type DetailsChange = Partial<
  Pick<BusinessDetails, "name" | "phone" | "googlePlace" | "timeZone">
> & {
  address?: ReturnType<typeof addressBody>;
  settleUpWeekday?: number;
  taxBasisPoints?: number | null;
};

export function useBusinessDetails(businessId: string) {
  const client = useQueryClient();
  const details = useQuery({
    queryKey: detailsKey(businessId),
    queryFn: async () =>
      valueOrThrow(await getApi().call(getBusinessDetails, { params: { businessId } })).business,
    staleTime: 0,
    // The phone and address leave memory with the page.
    gcTime: 0,
  });

  const save = async (body: DetailsChange): Promise<SaveAnswer> => {
    const result = await getApi().call(updateBusinessDetails, { params: { businessId }, body });
    if (!result.ok) return saveProblem(result);
    client.setQueryData(detailsKey(businessId), result.value.business);
    // The sidebar's name and other pages' dates come from it too.
    void client.invalidateQueries();
    return { kind: "saved" };
  };

  return {
    business: details.data,
    failed: details.isError && !details.isFetching,
    retry: () => void details.refetch(),
    save,
  } as const;
}
