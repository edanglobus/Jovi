// The Estimate card on both job pages (B485): one row that opens the estimate page. Its own read, so a
// failure stays in the card. Only for who has `job.close` (display only: the API decides).
import { isJobOpen, type JobStatus } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { type EstimateIds, estimateOptions } from "../estimate-read";
import { cardRow } from "../estimate-view";
import { estimateRoute } from "../routes";

type CardProps = { businessId: string; jobId: string; status: JobStatus };

export function EstimateCard({ businessId, jobId, status }: CardProps) {
  const signedIn = useSignedIn();
  if (!signedIn?.businesses[businessId]?.includes("job.close")) return null;
  return <Card ids={{ userId: signedIn.userId, businessId, jobId }} status={status} />;
}

function Card({ ids, status }: { ids: EstimateIds; status: JobStatus }) {
  const router = useRouter();
  const { data, isError, isFetching, refetch } = useQuery(estimateOptions(api.call, ids));
  if (data === undefined) {
    if (isError) {
      return (
        <GroupCard title={t("estimates.title")}>
          <ListRow
            title={t("estimates.loadFailed")}
            line={t("priced.tryAgain")}
            disabled={isFetching}
            onPress={() => void refetch()}
          />
        </GroupCard>
      );
    }
    // A closed job may have none, and then no card.
    if (!isJobOpen(status)) return null;
    return <GroupCard title={t("estimates.title")} note={t("estimates.loading")} />;
  }
  const row = data && cardRow(data, status);
  if (!row) return null;
  // "Create estimate" says it all: a band over it would say it twice.
  const isNew = row.amount === undefined;
  return (
    <GroupCard {...(!isNew && { title: t("estimates.title") })}>
      <ListRow {...row} onPress={() => router.push(estimateRoute(ids.businessId, ids.jobId))} />
    </GroupCard>
  );
}
