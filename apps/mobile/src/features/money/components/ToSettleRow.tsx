import { GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useJobsToSettle } from "../hooks/use-jobs-to-settle";
import { toSettleRow } from "../jobs-to-settle";

/** "14 jobs to settle" in Money (B670): opens the list. No number until it is read. */
export function ToSettleRow({ businessId }: { businessId: string }) {
  const router = useRouter();
  const { query } = useJobsToSettle(businessId);
  return (
    <GroupCard>
      <ListRow
        icon="list-checks"
        {...toSettleRow(query.data)}
        onPress={() => router.push(`/jobs-to-settle/${businessId}`)}
      />
    </GroupCard>
  );
}
