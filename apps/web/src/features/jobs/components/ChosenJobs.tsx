// Several jobs chosen in the list (B927, design/v4/servlex-look 27): the bar that gives or cancels them all.
import { Button, ChosenBar, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useCancelJobs } from "../hooks/use-cancel-jobs";
import type { GiveTo } from "../hooks/use-give-job";
import type { ListRow } from "../list-look";
import { CancelReasons } from "./CancelReasons";

export function ChosenJobs({
  chosen,
  techs,
  me,
  businessId,
  canCancel,
  onGive,
  onLeft,
  onCanceled,
}: {
  chosen: readonly ListRow[];
  techs: readonly GiveTo[];
  me: string | null;
  businessId: string;
  canCancel: boolean;
  onGive: (rows: readonly ListRow[], to: GiveTo) => void;
  /** These stay chosen. */
  onLeft: (jobIds: string[]) => void;
  onCanceled: (count: number) => void;
}) {
  const cancel = useCancelJobs(businessId, (failedIds, canceled) => {
    onLeft(failedIds);
    if (canceled > 0) onCanceled(canceled);
  });
  const ids = chosen.map(({ job }) => job.id);
  const count = ids.length;
  // A job whose tech is there already goes to nobody.
  const movable = chosen.filter(({ canGive }) => canGive);
  // "I'll take it" is last in every list of who can go.
  const people = [...techs.filter(({ id }) => id !== me), ...techs.filter(({ id }) => id === me)];
  return (
    <>
      <ChosenBar
        label={t("jobs.choose.bar")}
        count={t("jobs.choose.count", { count })}
        actions={[
          ...(movable.length > 0 && people.length > 0
            ? [
                {
                  label:
                    movable.length === count
                      ? t("jobs.choose.give")
                      : t("jobs.choose.giveSome", { count: movable.length }),
                  icon: "user" as const,
                  items: people.map((one) => ({
                    label: one.id === me ? t("jobs.give.takeIt") : one.name,
                    onSelect: () => onGive(movable, one),
                  })),
                },
              ]
            : []),
          ...(canCancel
            ? [{ label: t("jobs.choose.cancel"), icon: "x" as const, onPress: cancel.onOpen }]
            : []),
        ]}
        clear={{ label: t("jobs.choose.clear"), onPress: () => onLeft([]) }}
      />
      <Dialog
        role="alertdialog"
        open={cancel.isOpen}
        onOpenChange={(next) => {
          if (!next) cancel.onClose();
        }}
        title={t("jobs.choose.cancelTitle", { count })}
        description={t("jobs.choose.cancelLine")}
        footer={
          <>
            <Button variant="secondary" disabled={cancel.sending} onClick={cancel.onClose}>
              {t("jobs.choose.keep")}
            </Button>
            <Button
              variant="destructive"
              disabled={!cancel.sendable}
              loading={cancel.sending}
              onClick={() => void cancel.onSend(ids)}
            >
              {t("jobs.choose.cancelSend", { count })}
            </Button>
          </>
        }
      >
        <CancelReasons {...cancel} />
        {cancel.hasFailed ? (
          <FormNote tone="error">{t("jobs.choose.cancelFailed", { count })}</FormNote>
        ) : null}
      </Dialog>
    </>
  );
}
