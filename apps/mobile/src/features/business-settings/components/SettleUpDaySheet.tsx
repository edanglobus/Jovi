// Settle-up day sheet (design 268:9263): Monday to Sunday with a check on the pick, the summary
// "This week closes / Then every", and Save. Words and rules come from ../settle-up-day.ts; the
// pick and the save from ../hooks/use-settle-up-day.ts.
import type { BusinessDetails } from "@jovi/shared";
import { Button, GroupCard, ListRow, StateCard } from "@jovi/ui";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import { useSettleUpSave } from "../hooks/use-settle-up-day";
import { type SettleUpSaveOutcome, settleUpSheet } from "../settle-up-day";

export function SettleUpDaySheet({
  business,
  onClose,
}: {
  business: BusinessDetails;
  /** The sheet is done: saved, unchanged or no longer allowed (then the page says so). */
  onClose: (done?: SettleUpSaveOutcome) => void;
}) {
  const day = useSettleUpSave(business.id, business.settleUp.weekday);
  const sheet = settleUpSheet({
    saved: business.settleUp,
    picked: day.picked,
    timeZone: business.timeZone,
    now: new Date(),
  });
  const { outcome } = day;
  const close = () => onClose();
  const save = async () => {
    const done = await day.save();
    if (done?.closes) onClose(done);
  };

  return (
    <BottomSheet
      title={sheet.title}
      line={sheet.body}
      closeLabel={t("businessSettings.settleUp.close")}
      onClose={close}
      footer={
        <>
          {outcome && !outcome.closes ? (
            <StateCard
              inline
              tone={outcome.kind === "offline" ? "warning" : "danger"}
              title={outcome.text}
            />
          ) : null}
          <Button loading={day.saving} onPress={() => void save()}>
            {sheet.save.label}
          </Button>
        </>
      }
    >
      <GroupCard role="radiogroup">
        {sheet.days.map((one) => (
          <ListRow
            key={one.weekday}
            title={one.name}
            {...(one.hint && { line: one.hint })}
            picked={one.checked}
            onPress={() => day.pick(one.weekday)}
          />
        ))}
      </GroupCard>
      <GroupCard>
        <ListRow title={sheet.summary.closesLabel} value={sheet.summary.closesOn} />
        <ListRow title={sheet.summary.everyLabel} value={sheet.summary.every} />
      </GroupCard>
    </BottomSheet>
  );
}
