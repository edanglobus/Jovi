// Filter jobs / Sheet (design search-and-filters-shared), the groups that need no new data:
// Status and Payment. "Show N jobs" counts the picked filters; Show applies them.
import type { JobStatus, PaymentMethod } from "@jovi/shared";
import {
  LegacyButton as Button,
  type Choice,
  ChoiceChips,
  radius,
  space,
  textStyles,
  themed,
} from "@jovi/ui";
import { Modal, Pressable, Text, View } from "react-native";
import { t } from "../../../i18n";
import {
  filterCountLabel,
  type HistoryFilters,
  OPEN_STATUSES,
  resetHistoryFilters,
} from "../history";

type StatusPick = "open" | "done" | "canceled";
const statusChoices: Choice<StatusPick>[] = [
  { value: "open", label: t("history.statusOpen") },
  { value: "done", label: t("history.statusDone") },
  { value: "canceled", label: t("history.statusCanceled") },
];
const statusesOf: Record<StatusPick, JobStatus[]> = {
  open: OPEN_STATUSES,
  done: ["done"],
  canceled: ["canceled"],
};
const methods: PaymentMethod[] = ["cash", "card", "check", "zelle", "venmo"];
const methodChoices: Choice<PaymentMethod>[] = methods.map((value) => ({
  value,
  label: t(`close.method.${value}`),
}));

function pickedStatus(statuses: JobStatus[]): StatusPick | null {
  const found = (Object.keys(statusesOf) as StatusPick[]).find(
    (key) => statusesOf[key].join() === statuses.join(),
  );
  return found ?? null;
}

export function FilterSheet({
  open,
  picked,
  count,
  onChange,
  onShow,
  onClose,
}: {
  open: boolean;
  picked: HistoryFilters;
  /** Jobs the picked filters match; null while counting. */
  count: number | null;
  onChange: (filters: HistoryFilters) => void;
  onShow: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("history.filterClose")}
        style={styles.shade}
        onPress={onClose}
      />
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text accessibilityRole="header" style={styles.title}>
          {t("history.filterTitle")}
        </Text>
        <ChoiceChips
          label={t("history.status")}
          choices={statusChoices}
          picked={pickedStatus(picked.statuses)}
          onPick={(value) => onChange({ ...picked, statuses: value ? statusesOf[value] : [] })}
        />
        <ChoiceChips
          label={t("history.payment")}
          choices={methodChoices}
          picked={picked.methods[0] ?? null}
          onPick={(value) => onChange({ ...picked, methods: value ? [value] : [] })}
        />
        <View style={styles.buttons}>
          <View style={styles.reset}>
            <Button
              variant="ghost"
              label={t("history.reset")}
              onPress={() => onChange(resetHistoryFilters(picked))}
            />
          </View>
          <View style={styles.show}>
            <Button
              variant="accent"
              label={count === null ? t("history.filters") : filterCountLabel(count)}
              onPress={onShow}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed((colors) => ({
  shade: { flex: 1 },
  sheet: {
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
  title: { ...textStyles.title2, color: colors.legacy.ink },
  buttons: { flexDirection: "row", gap: space.md },
  reset: { flex: 1 },
  show: { flex: 2 },
}));
