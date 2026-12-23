// "The split" of Close the job (B321): the API's preview in words, never the app's own sums.
import { Button, DrawerLines, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { splitWords } from "../close";
import type { CloseJobView } from "../hooks/use-close-job";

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
      const { lines, note } = splitWords(view.preview, close.techName);
      return (
        <>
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
