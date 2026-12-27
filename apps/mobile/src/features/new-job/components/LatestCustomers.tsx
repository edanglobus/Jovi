// The latest customers as chips over the card (B858): one press fills the caller in, one more takes them out.
import { ChoiceChips } from "@jovi/ui";
import { t } from "../../../i18n";
import { customerTitle } from "../customer-search";
import type { NewJobForm } from "../hooks/use-new-job";

type Fields = Pick<NewJobForm, "latest" | "customer" | "pickCustomer" | "clearCustomer">;

export function LatestCustomers({ form }: { form: Fields }) {
  const { latest, customer } = form;
  if (latest.length === 0) return null;
  return (
    <ChoiceChips
      label={t("newJob.latest")}
      choices={latest.map((one) => ({ value: one.id, label: customerTitle(one) }))}
      picked={latest.find(({ phone }) => phone === customer?.phone)?.id ?? null}
      onPick={(id) => {
        const found = latest.find((one) => one.id === id);
        if (found) form.pickCustomer(found);
        else form.clearCustomer();
      }}
      oneLine
    />
  );
}
