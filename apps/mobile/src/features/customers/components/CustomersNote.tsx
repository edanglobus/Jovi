// The place of the list or the customer while there is nothing to show: loading, failed, no internet.
import { StateCard, type StateCardTone } from "@jovi/ui";
import { type TextKey, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { NotLoaded } from "../../shell";
import type { CustomersState } from "../customers";

type NoRows = Exclude<CustomersState, "ready">;

const LOOKS: Record<NoRows, { tone: StateCardTone; title: TextKey; body: TextKey | null }> = {
  loading: { tone: "neutral", title: "customers.loading", body: null },
  failed: { tone: "danger", title: "customers.failed", body: "customers.failedBody" },
  offline: { tone: "warning", title: "customers.offline", body: "customers.offlineBody" },
};

export function CustomersNote({
  state,
  onRetry,
  isOne = false,
}: {
  state: NoRows;
  onRetry: () => void;
  /** Of one customer, not the list. */
  isOne?: boolean;
}) {
  const isNewLook = useIsNewLook();
  if (isNewLook && state === "failed") {
    const what = t(isOne ? "notLoaded.customer" : "notLoaded.customers");
    return <NotLoaded what={what} onRetry={onRetry} />;
  }
  const { tone, title, body } = LOOKS[state];
  return (
    <StateCard
      inline
      tone={tone}
      title={t(title)}
      body={body && t(body)}
      action={state === "loading" ? null : { label: t("customers.retry"), onPress: onRetry }}
    />
  );
}
