// Close with something typed (B858): keep the job for later, throw it away, or stay.
import { Dialog } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";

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
  const isNewLook = useIsNewLook();
  return (
    <Dialog
      visible={visible}
      title={t(isNewLook ? "newJob.stop.title" : "newJob.leave.title")}
      body={isNewLook ? "" : t("newJob.leave.body")}
      main={{
        label: t(isNewLook ? "newJob.stop.later" : "newJob.finishLater"),
        onPress: onFinishLater,
      }}
      second={{ label: t("newJob.leave.throwAway"), onPress: onThrowAway, danger: true }}
      {...(!isNewLook && { last: { label: t("newJob.leave.stay"), onPress: onStay } })}
      onClose={onStay}
    />
  );
}
