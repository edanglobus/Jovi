import type { Balance } from "@jovi/shared";
import { Button, Drawer, DrawerAmount, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { ErrorState, LoadingState } from "../../ui";
import type { LinesView } from "../hooks/use-money";
import type { SettleView } from "../hooks/use-settle";
import { amountText, techLabel } from "../money";
import { LineList } from "./LineList";
import { SettleConfirm } from "./SettleConfirm";

function Lines({
  lines,
  timeZone,
  balanceCents,
  hasPrimary,
}: {
  lines: LinesView;
  timeZone: string;
  balanceCents: number;
  /** Settle up or the confirm step shows its primary button. */
  hasPrimary: boolean;
}) {
  if (lines.state === "loading") return <LoadingState label={t("money.lines.loading")} />;
  if (lines.state === "error") {
    return (
      <ErrorState
        title={t("money.lines.error")}
        onRetry={lines.onRetry}
        retryVariant={hasPrimary ? "secondary" : "primary"}
      />
    );
  }
  if (lines.entries.length === 0) return null;
  return (
    <DrawerSection title={t("money.lines.title")}>
      <LineList entries={lines.entries} timeZone={timeZone} balanceCents={balanceCents} />
      {lines.state === "more_failed" ? (
        <DrawerNote
          role="alert"
          action={
            <Button variant="secondary" size="sm" onClick={() => lines.onMore()}>
              {t("ui.error.retry")}
            </Button>
          }
        >
          {t("money.lines.moreError")}
        </DrawerNote>
      ) : lines.hasMore ? (
        <Button variant="tertiary" size="sm" onClick={() => lines.onMore()}>
          {t("money.lines.more")}
        </Button>
      ) : null}
    </DrawerSection>
  );
}

/** One tech beside the table: who owes whom, the jobs behind it, and Settle up with its confirm step. */
export function TechDrawer({
  tech,
  lines,
  settle,
  timeZone,
  canSettle,
  canSend,
  onClose,
  returnTo,
}: {
  tech: Balance;
  lines: LinesView;
  settle: SettleView;
  timeZone: string;
  /** settlement.manage in the business; display only. */
  canSettle: boolean;
  canSend: boolean;
  onClose: () => void;
  returnTo: () => HTMLElement | null;
}) {
  const name = personName(tech.techName);
  const words = settle.confirming?.techId === tech.techId ? settle.confirming.words : null;
  const note = settle.note?.techId === tech.techId ? settle.note.text : null;
  const showClose = canSettle && tech.balanceCents !== 0 && !words;
  return (
    <Drawer
      open
      modal={false}
      subject={tech.techId}
      title={name}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      footer={
        showClose ? (
          <Button size="sm" onClick={() => settle.open(tech)}>
            {t("money.settleUp")}
          </Button>
        ) : undefined
      }
    >
      <DrawerSection title={techLabel(tech.balanceCents, name)}>
        {tech.balanceCents === 0 ? null : (
          <DrawerAmount>{amountText(tech.balanceCents)}</DrawerAmount>
        )}
        {note ? <DrawerNote role="status">{note}</DrawerNote> : null}
        {words && canSettle ? (
          <SettleConfirm words={words} settle={settle} canSend={canSend} />
        ) : null}
      </DrawerSection>
      <Lines
        lines={lines}
        timeZone={timeZone}
        balanceCents={tech.balanceCents}
        hasPrimary={showClose || (canSettle && words !== null)}
      />
    </Drawer>
  );
}
