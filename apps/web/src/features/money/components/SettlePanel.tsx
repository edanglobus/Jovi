// One tech beside Money in the new look (B958, design/v4/servlex-look picture 37): who owes whom is the title, said
// once; then the jobs, to check before saying yes; the button is at the bottom with what it does.
import { firstNameOf, type ListedBalance } from "@jovi/shared";
import { Button, Drawer, DrawerNote } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import type { LinesView } from "../hooks/use-money";
import type { SettleView } from "../hooks/use-settle";
import { amountText, techLabel } from "../money";
import { TechLines } from "./TechLines";

export type SettlePanelProps = {
  tech: ListedBalance;
  lines: LinesView;
  settle: SettleView;
  timeZone: string;
  /** settlement.manage in the business; display only. */
  canSettle: boolean;
  /** Off while offline: nothing can be sent. */
  canSend: boolean;
  onClose: () => void;
  returnTo: () => HTMLElement | null;
};

export function SettlePanel(props: SettlePanelProps) {
  const { tech, lines, settle, timeZone, canSettle, onClose, returnTo } = props;
  const { techId, balanceCents, jobs } = tech;
  const first = firstNameOf(tech.techName) || personName(tech.techName);
  const words = canSettle && settle.confirming?.techId === techId ? settle.confirming.words : null;
  const note = settle.note?.techId === techId ? settle.note.text : null;
  const isOpen = balanceCents !== 0;
  const label = techLabel(balanceCents, first);
  const amount = amountText(balanceCents);
  return (
    <Drawer
      open
      modal={false}
      isGrouped
      subject={techId}
      // The step keeps the amount it opened with: that is what the button sends.
      title={words?.title ?? (isOpen ? t("money.panel.title", { label, amount }) : label)}
      facts={isOpen && jobs > 0 ? t("money.settle.jobsSinceLast", { count: jobs }) : undefined}
      closeLabel={t("ui.close")}
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      {...(words && { footerNote: settle.failed ?? words.hint })}
      footer={canSettle && isOpen ? <Buttons {...props} words={words} /> : undefined}
    >
      {note ? <DrawerNote role="status">{note}</DrawerNote> : null}
      <TechLines
        lines={lines}
        timeZone={timeZone}
        balanceCents={balanceCents}
        hasPrimary={canSettle && isOpen}
        first={first}
        total={{ title: label, amount }}
      />
    </Drawer>
  );
}

function Buttons({
  tech,
  settle,
  canSend,
  words,
}: SettlePanelProps & { words: NonNullable<SettleView["confirming"]>["words"] | null }) {
  if (!words) {
    return (
      <Button size="sm" onClick={() => settle.open(tech)}>
        {t("money.settleUp")}
      </Button>
    );
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => settle.cancel()}>
        {words.cancel}
      </Button>
      <Button
        size="sm"
        disabled={!canSend || settle.sending}
        onClick={() => {
          if (canSend) settle.confirm();
        }}
      >
        {settle.failed ? t("ui.error.retry") : words.shortConfirm}
      </Button>
    </>
  );
}
