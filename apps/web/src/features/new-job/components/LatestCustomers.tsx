// The latest customers as chips over the fields (B859): one press fills the caller in, one more takes them out.
import { ChoiceChips } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { customerTitle } from "../customer-search";
import type { NewJobForm } from "../hooks/use-new-job";

export function LatestCustomers({
  form,
  isOnePage = false,
}: {
  form: NewJobForm;
  /** In one line with no title (B1034). */
  isOnePage?: boolean;
}) {
  const { latest, customer } = form;
  if (latest.length === 0) return null;
  return (
    <div data-field="latest" style={{ minInlineSize: 0 }}>
      <ChoiceChips
        label={t("newJob.latest")}
        {...(isOnePage && { hideLabel: true, isOneLine: true })}
        choices={latest.map((one) => ({ value: one.id, label: customerTitle(one) }))}
        picked={latest.find(({ phone }) => phone === customer?.phone)?.id ?? null}
        onPick={(id) => {
          const found = latest.find((one) => one.id === id);
          if (found) form.pickCustomer(found);
          else form.clearCustomer();
        }}
      />
    </div>
  );
}
