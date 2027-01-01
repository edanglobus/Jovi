// Job actions after a tap on a job on the board: Open the job, Change tech and Cancel job, then the
// other open jobs behind the same row. What shows comes from ../job-actions.ts and ../open-jobs.ts.
import { Button, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import type { jobActions } from "../job-actions";

export function JobActionsSheet({
  sheet,
  others,
  onOther,
  onOpenJob,
  onChangeTech,
  onCancelJob,
  onDismiss,
  onClose,
}: {
  sheet: ReturnType<typeof jobActions> | null;
  others: readonly { id: string; title: string }[];
  /** The sheet turns to that job. */
  onOther: (id: string) => void;
  onOpenJob: () => void;
  onChangeTech: () => void;
  onCancelJob: () => void;
  /** iOS only: Job actions has gone, so the next sheet may open. */
  onDismiss: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      isOpen={sheet !== null}
      title={sheet?.title ?? ""}
      line={sheet?.status}
      closeLabel={t("board.actions.close")}
      onClose={onClose}
      onDismiss={onDismiss}
    >
      {sheet?.open ? <Button onPress={onOpenJob}>{sheet.open.title}</Button> : null}
      {sheet?.change ? (
        <Button variant="secondary" onPress={onChangeTech}>
          {sheet.change.title}
        </Button>
      ) : null}
      {sheet?.cancel ? (
        <>
          <Button variant="quietDestructive" onPress={onCancelJob}>
            {sheet.cancel.title}
          </Button>
          <FormNote align="center">{sheet.cancel.subtitle}</FormNote>
        </>
      ) : null}
      {others.length > 0 ? (
        <GroupCard title={t("board.actions.others")}>
          {others.map(({ id, title }) => (
            <ListRow key={id} title={title} onPress={() => onOther(id)} />
          ))}
        </GroupCard>
      ) : null}
    </BottomSheet>
  );
}
