// Cancel this job? (B227, design jobs-cancel-job-reason 212:10356): the line under the title,
// four reasons (Other opens a short text field), then Keep job (the safe choice) and Cancel job.
import { Button, DrawerPicks, FormNote, Input } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { PanelCheck } from "../../ui";
import { CANCEL_OTHER_MAX, type CancelChoice, cancelChoices } from "../cancel";
import type { CancelView } from "../hooks/use-cancel";

export function CancelDialog({ cancel, line }: { cancel: CancelView; line: string }) {
  if (!cancel.open) return null;
  const { failure } = cancel;
  return (
    <PanelCheck
      title={t("jobs.cancel.title")}
      description={line}
      stay={{ label: t("jobs.cancel.keep"), onPress: cancel.onClose }}
      go={{
        label: t("jobs.cancel.send"),
        onPress: cancel.onSend,
        disabled: !cancel.sendable || cancel.sending,
        destructive: true,
      }}
    >
      <DrawerPicks
        label={t("jobs.cancel.reasons")}
        items={cancelChoices().map(({ value, label }) => ({ id: value, name: label }))}
        picked={cancel.choice}
        onPick={(id) => cancel.onChoice(id as CancelChoice)}
      />
      {cancel.choice === "other" ? (
        <Input
          label={t("jobs.cancel.otherHint")}
          hideLabel
          placeholder={t("jobs.cancel.otherHint")}
          maxLength={CANCEL_OTHER_MAX}
          value={cancel.other}
          onChange={(event) => cancel.onOther(event.target.value)}
        />
      ) : null}
      {failure ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "var(--space-sm)",
          }}
        >
          <FormNote tone="error">{failure.message}</FormNote>
          {failure.tryAgain ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={cancel.onRetry}
              disabled={cancel.sending}
            >
              {t("jobs.cancel.tryAgain")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </PanelCheck>
  );
}
