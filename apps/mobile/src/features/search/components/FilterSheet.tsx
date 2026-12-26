// Filter jobs / Sheet (design search-and-filters-shared): Date, Status, Technician (owner only),
// Payment, Saved sets (B505), the Save as toggle, Reset and "Show N jobs". The logic is in search.ts.
import type { PaymentMethod, SavedDateRange } from "@jovi/shared";
import {
  LegacyButton as Button,
  type Choice,
  ChoiceChips,
  radius,
  space,
  textStyles,
  themed,
  useColors,
} from "@jovi/ui";
import { Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { t } from "../../../i18n";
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
  const styles = useStyles();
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
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={onDismiss}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("search.sheetClose")}
        style={styles.shade}
        onPress={onClose}
      />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>
            {t("search.sheetTitle")}
          </Text>
          <Button
            variant="ghost"
            size="medium"
            label={t("search.savedSets.title")}
            onPress={onSavedSets}
          />
        </View>
        <ScrollView contentContainerStyle={styles.groups}>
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
            <View style={styles.save}>
              <Text style={styles.saveText}>{toggle.label}</Text>
              <Switch
                accessibilityLabel={toggle.label}
                value={toggle.saved || saveOn}
                disabled={toggle.saved}
                onValueChange={onSaveOn}
                trackColor={{ true: colors.legacy.success, false: colors.legacy.separator }}
              />
            </View>
          ) : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}
        </ScrollView>
        <View style={styles.buttons}>
          <View style={styles.reset}>
            <Button
              variant="ghost"
              label={t("search.reset")}
              onPress={() => onChange(resetPicks())}
            />
          </View>
          <View style={styles.show}>
            <Button variant="accent" label={showLabel} onPress={onShow} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
    maxHeight: "90%",
    gap: space.lg,
    padding: space.xl,
    paddingBottom: space.xxl,
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    backgroundColor: colors.legacy.surface,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.legacy.separator,
  },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  groups: { gap: space.lg },
  save: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  saveText: { ...textStyles.body, color: colors.legacy.ink, flex: 1 },
  message: { ...textStyles.callout, color: colors.legacy.danger },
  buttons: { flexDirection: "row", gap: space.md },
  reset: { flex: 1 },
  show: { flex: 2 },
}));
