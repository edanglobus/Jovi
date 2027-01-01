import type { Balance } from "@jovi/shared";
import { Button, Drawer, DrawerAmount, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import type { LinesView } from "../hooks/use-money";
import type { SettleView } from "../hooks/use-settle";
import { amountText, techLabel } from "../money";
import { SettleConfirm } from "./SettleConfirm";
import { TechLines } from "./TechLines";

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
      <TechLines
        lines={lines}
        timeZone={timeZone}
        balanceCents={tech.balanceCents}
        hasPrimary={showClose || (canSettle && words !== null)}
      />
    </Drawer>
  );
}
