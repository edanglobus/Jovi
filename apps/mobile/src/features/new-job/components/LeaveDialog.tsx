// Close with something typed (B858): keep the job for later, throw it away, or stay.
import { Button, Dialog } from "@jovi/ui";
import { t } from "../../../i18n";

export function LeaveDialog({
  visible,
  onFinishLater,
  onThrowAway,
  onStay,
}: {
  visible: boolean;
  onFinishLater: () => void;
  onThrowAway: () => void;
  onStay: () => void;
}) {
  return (
    <Dialog
      visible={visible}
      title={t("newJob.leave.title")}
      body={t("newJob.leave.body")}
      main={{ label: t("newJob.finishLater"), onPress: onFinishLater }}
      second={{ label: t("newJob.leave.throwAway"), onPress: onThrowAway, danger: true }}
      onClose={onStay}
    >
      <Button variant="tertiary" onPress={onStay}>
        {t("newJob.leave.stay")}
      </Button>
    </Dialog>
  );
}
