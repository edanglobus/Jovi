// "The split" of Close the job (B321): the API's preview in words, never the app's own sums.
import { firstNameOf } from "@jovi/shared";
import { Button, DrawerLines, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { type CloseDraft, customerCard, splitWords } from "../close";
import type { CloseJobView } from "../hooks/use-close-job";

/** What the customer pays, line by line (B1011); nothing without a fee or a part price. */
export function CustomerPart({ close, draft }: { close: CloseJobView; draft: CloseDraft }) {
  const lines = customerCard(draft, close);
  if (!lines) return null;
  const name = firstNameOf(close.customerName);
  return (
    <DrawerSection
      title={name ? t("jobs.close.receiptOf", { name }) : t("jobs.close.receiptOfCustomer")}
    >
      <DrawerLines items={lines} />
    </DrawerSection>
  );
}

export function CloseSplit({ close }: { close: CloseJobView }) {
  return (
    <DrawerSection title={t("jobs.close.split")}>
      <Split close={close} />
    </DrawerSection>
  );
}

function Split({ close }: { close: CloseJobView }) {
  const { view, onRetry } = close.preview;
  switch (view.kind) {
    case "waiting":
      return <DrawerNote>{t("jobs.close.splitWaits")}</DrawerNote>;
    case "loading":
      return <DrawerNote role="status">{t("jobs.close.splitLoading")}</DrawerNote>;
    case "ready": {
      const { lines: all, note } = splitWords(view.preview, close.techName);
      // The tax and the total stand with the customer's lines, when those show.
      const isApart = close.draft !== null && customerCard(close.draft, close) !== null;
      const lines = isApart ? all.filter(({ key }) => key !== "tax" && key !== "total") : all;
      return (
        <>
          {isApart ? <DrawerNote>{t("jobs.close.onlyYou")}</DrawerNote> : null}
          <DrawerLines size="lg" items={lines} />
          <DrawerNote>{note}</DrawerNote>
        </>
      );
    }
    case "changed":
      return <DrawerNote role="alert">{close.changed}</DrawerNote>;
    default:
      return (
        <DrawerNote
          role="alert"
          action={
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t("jobs.close.tryAgain")}
            </Button>
          }
        >
          {t(view.kind === "offline" ? "jobs.close.splitOffline" : "jobs.close.splitFailed")}
        </DrawerNote>
      );
  }
}
