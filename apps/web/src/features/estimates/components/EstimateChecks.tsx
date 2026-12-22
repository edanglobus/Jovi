// The checks before something that can't be taken back (B334).
import { type EstimateDecision, type HandDecisionWay, handDecisionWays } from "@jovi/shared";
import { Button, Dialog, FormNote, Segmented } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { moneyText, numberText } from "../estimates";
import type { EstimateEditor } from "../hooks/use-estimate-editor";

type Check = NonNullable<EstimateEditor["check"]>;

function Confirm({
  check,
  busy,
  title,
  description,
  children,
}: {
  check: Check;
  busy: boolean;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) check.onCancel();
      }}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={check.onCancel}>
            {t("estimates.cancel")}
          </Button>
          <Button disabled={!check.canConfirm} onClick={check.onConfirm}>
            {t("estimates.confirm")}
          </Button>
        </>
      }
    >
      {children}
      {check.failed ? <FormNote tone="error">{t("estimates.checkFailed")}</FormNote> : null}
    </Dialog>
  );
}

const names = ({ estimate }: Check) => ({
  number: numberText(estimate),
  total: moneyText(estimate.totalCents),
});

export function SendCheck({ check, busy }: { check: Check; busy: boolean }) {
  return (
    <Confirm
      check={check}
      busy={busy}
      title={t("estimates.sendCheck", names(check))}
      description={t("estimates.sendCheckBody")}
    />
  );
}

export function DecisionCheck({
  check,
  kind,
  busy,
}: {
  check: Check;
  kind: EstimateDecision;
  busy: boolean;
}) {
  return (
    <Confirm
      check={check}
      busy={busy}
      title={t(`estimates.${kind}Check`, names(check))}
      description={t(`estimates.${kind}CheckBody`)}
    >
      <FormNote>{t("estimates.howAsk")}</FormNote>
      <Segmented<HandDecisionWay>
        label={t("estimates.howAsk")}
        options={handDecisionWays.map((value) => ({ value, label: t(`estimates.way.${value}`) }))}
        value={check.way}
        onValueChange={check.onWay}
        disabled={busy}
      />
    </Confirm>
  );
}

/** Unsaved text, and the person is going somewhere else. */
export function LeaveCheck({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) onStay();
      }}
      title={t("estimates.leave")}
      description={t("estimates.leaveBody")}
      footer={
        <>
          <Button variant="secondary" onClick={onLeave}>
            {t("estimates.leaveAnyway")}
          </Button>
          <Button onClick={onStay}>{t("estimates.stay")}</Button>
        </>
      }
    />
  );
}
