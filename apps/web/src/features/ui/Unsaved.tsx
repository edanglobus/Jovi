// What a form with unsaved text asks and says (B334, B562).
import { Button, Dialog } from "@jovi/ui/web";
import { t } from "../../i18n";
import { Banner } from "./Banner";

/** Unsaved text, and the person is going somewhere else. */
export function LeaveCheck({
  body,
  onLeave,
  onStay,
}: {
  body: string;
  onLeave: () => void;
  onStay: () => void;
}) {
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) onStay();
      }}
      title={t("priced.leave")}
      description={body}
      footer={
        <>
          <Button variant="secondary" onClick={onLeave}>
            {t("priced.leaveAnyway")}
          </Button>
          <Button onClick={onStay}>{t("priced.stay")}</Button>
        </>
      }
    />
  );
}

/** Someone else saved it: the typed text stays until the person asks for the saved one. */
export function ConflictBanner({
  title,
  disabled,
  onShowSaved,
}: {
  title: string;
  disabled: boolean;
  onShowSaved: () => void;
}) {
  return (
    <Banner
      type="warning"
      title={title}
      body={t("priced.conflictBody")}
      action={{ label: t("priced.showSaved"), onPress: onShowSaved, disabled }}
    />
  );
}
