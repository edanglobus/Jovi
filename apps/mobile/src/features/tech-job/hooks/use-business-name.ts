import { worksForBusiness } from "@jovi/shared";
import { useSignedIn } from "../../auth";
import { useWorkBusinesses } from "../../my-schedule";

/** The name of the business a job is for, when the person works for it; null: they run it, or it is not read yet. */
export function useBusinessName(businessId: string): string | null {
  const isWork = worksForBusiness(useSignedIn()?.businesses ?? {}, businessId);
  const { businesses } = useWorkBusinesses(isWork);
  return (isWork && businesses?.find((one) => one.id === businessId)?.name) || null;
}
