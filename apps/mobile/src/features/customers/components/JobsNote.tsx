// The place of the customer's jobs while there is no row: loading, failed, none (B507). They fail on
// their own: the customer stays.
import { GroupCard } from "@jovi/ui";
import { t } from "../../../i18n";
import type { CustomersState } from "../customers";
import { RetryLine } from "./RetryLine";

export function JobsNote({ state, onRetry }: { state: CustomersState; onRetry: () => void }) {
  const title = t("customers.jobsTitle");
  if (state === "loading") return <GroupCard title={title} note={t("customers.jobsLoading")} />;
  if (state === "ready") return <GroupCard title={title} note={t("customers.noJobs")} />;
  return (
    <GroupCard title={title}>
      <RetryLine text={t("customers.jobsFailed")} onRetry={onRetry} />
    </GroupCard>
  );
}
