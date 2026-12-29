// Why a job is canceled: four reasons, Other opens a short text field. For one job (B227) and for the chosen ones (B927).
import { DrawerPicks, Input } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { CANCEL_OTHER_MAX, type CancelChoice, cancelChoices } from "../cancel";

export function CancelReasons({
  choice,
  other,
  onChoice,
  onOther,
}: {
  choice: CancelChoice;
  other: string;
  onChoice: (choice: CancelChoice) => void;
  onOther: (text: string) => void;
}) {
  return (
    <>
      <DrawerPicks
        label={t("jobs.cancel.reasons")}
        items={cancelChoices().map(({ value, label }) => ({ id: value, name: label }))}
        picked={choice}
        onPick={(id) => onChoice(id as CancelChoice)}
      />
      {choice === "other" ? (
        <Input
          label={t("jobs.cancel.otherHint")}
          hideLabel
          placeholder={t("jobs.cancel.otherHint")}
          maxLength={CANCEL_OTHER_MAX}
          value={other}
          onChange={(event) => onOther(event.target.value)}
        />
      ) : null}
    </>
  );
}
