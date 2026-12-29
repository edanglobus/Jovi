// The place of the customer's jobs while there is no row: loading, failed, none (B507). They fail on
// their own: the customer stays.
import { GroupCard } from "@jovi/ui";
import { t } from "../../../i18n";
import type { CustomersState } from "../customers";
import { RetryLine } from "./RetryLine";

type Props = {
  state: CustomersState;
  onRetry: () => void;
  /** In a tab that says Jobs already. */
  isInTab?: boolean;
};

export function JobsNote({ state, onRetry, isInTab = false }: Props) {
  const title = isInTab ? undefined : t("customers.jobsTitle");
  if (state === "loading") return <GroupCard title={title} note={t("customers.jobsLoading")} />;
  if (state === "ready") return <GroupCard title={title} note={t("customers.noJobs")} />;
  return (
    <GroupCard title={title}>
      <RetryLine text={t("customers.jobsFailed")} onRetry={onRetry} />
    </GroupCard>
  );
}
