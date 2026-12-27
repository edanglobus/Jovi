// Filter jobs / Sheet (design search-and-filters-shared): Date, Status, Technician (owner only),
// Payment, Saved sets (B505), the Save as toggle, Reset and "Show N jobs". The logic is in search.ts.
import type { PaymentMethod, SavedDateRange } from "@jovi/shared";
import {
  Button,
  type Choice,
  ChoiceChips,
  FormNote,
  GroupCard,
  ListRow,
  useColors,
} from "@jovi/ui";
import { Switch } from "react-native";
import { t } from "../../../i18n";
import { BottomSheet } from "../../shell";
import {
  dateChoices,
  dateLabel,
  paymentChoices,
  paymentLabel,
  resetPicks,
  type SearchPicks,
  type StatusPick,
  statusChoices,
  statusLabel,
  type TechPick,
} from "../search";

export function FilterSheet({
  open,
  today,
  picks,
  techs,
  showLabel,
  toggle,
  saveOn,
  message,
  onChange,
  onSaveOn,
  onShow,
  onClose,
  onSavedSets,
  onDismiss,
}: {
  open: boolean;
  /** yyyy-mm-dd in the business time zone: names this month's chip. */
  today: string;
  picks: SearchPicks;
  /** null: no Technician group (a tech sees only own jobs). */
  techs: TechPick[] | null;
  showLabel: string;
  toggle: { label: string; on: boolean; saved: boolean } | null;
  saveOn: boolean;
  message: string | null;
  onChange: (picks: SearchPicks) => void;
  onSaveOn: (on: boolean) => void;
  onShow: () => void;
  onClose: () => void;
  onSavedSets: () => void;
  /** iPhone only: the sheet has gone, so the next one can open. */
  onDismiss: () => void;
}) {
  const colors = useColors();
  const dates: Choice<SavedDateRange>[] = dateChoices.map((value) => ({
    value,
    label: dateLabel(value, today),
  }));
  const statuses: Choice<StatusPick>[] = statusChoices.map((value) => ({
    value,
    label: statusLabel(value),
  }));
  const payments: Choice<PaymentMethod>[] = paymentChoices.map((value) => ({
    value,
    label: paymentLabel(value),
  }));
  const techList: Choice<string>[] = (techs ?? []).map((tech) => ({
    value: tech.id,
    label: tech.name,
  }));
  return (
    <BottomSheet
      isOpen={open}
      title={t("search.sheetTitle")}
      action={{ label: t("search.savedSets.title"), onPress: onSavedSets }}
      closeLabel={t("search.sheetClose")}
      onClose={onClose}
      onDismiss={onDismiss}
      footer={
        <>
          <Button onPress={onShow}>{showLabel}</Button>
          <Button variant="tertiary" onPress={() => onChange(resetPicks())}>
            {t("search.reset")}
          </Button>
        </>
      }
    >
      <ChoiceChips
        label={t("search.date")}
        choices={dates}
        picked={picks.date}
        onPick={(date) => onChange({ ...picks, date })}
      />
      <ChoiceChips
        label={t("search.status")}
        choices={statuses}
        picked={picks.status}
        onPick={(status) => onChange({ ...picks, status })}
      />
      {techs ? (
        <ChoiceChips
          label={t("search.technician")}
          choices={techList}
          picked={picks.tech?.id ?? null}
          onPick={(id) => onChange({ ...picks, tech: techs.find((x) => x.id === id) ?? null })}
        />
      ) : null}
      <ChoiceChips
        label={t("search.payment")}
        choices={payments}
        picked={picks.payment}
        onPick={(payment) => onChange({ ...picks, payment })}
      />
      {toggle ? (
        <GroupCard>
          <ListRow
            title={toggle.label}
            end={
              <Switch
                accessibilityLabel={toggle.label}
                value={toggle.saved || saveOn}
                disabled={toggle.saved}
                onValueChange={onSaveOn}
                trackColor={{ true: colors.action.primary, false: colors.border.strong }}
              />
            }
          />
        </GroupCard>
      ) : null}
      {message ? <FormNote tone="error">{message}</FormNote> : null}
    </BottomSheet>
  );
}
