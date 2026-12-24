// The customer's jobs, newest first (B507). Loads and fails on its own: the customer stays.
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { cardJobRow } from "../customers";
import type { CustomerJobs } from "../hooks/use-customer";
import { RetryLine } from "./RetryLine";

export function JobsCard({ jobs, timeZone }: { jobs: CustomerJobs; timeZone: string }) {
  const { query, state, items } = jobs;
  const now = new Date();
  const title = t("customers.jobsTitle");
  if (state === "loading") return <GroupCard title={title} note={t("customers.jobsLoading")} />;
  if (state !== "ready") {
    return (
      <GroupCard title={title}>
        <RetryLine text={t("customers.jobsFailed")} onRetry={() => void query.refetch()} />
      </GroupCard>
    );
  }
  if (items.length === 0) return <GroupCard title={title} note={t("customers.noJobs")} />;
  return (
    <GroupCard title={title} count={t("customers.newest")}>
      {items.map((job) => (
        <ListRow key={job.id} {...cardJobRow(job, timeZone, now)} />
      ))}
      {query.isFetchNextPageError ? (
        <RetryLine text={t("customers.moreFailed")} onRetry={() => void query.fetchNextPage()} />
      ) : null}
    </GroupCard>
  );
}
