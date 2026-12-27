// Filter jobs / Sheet (design search-and-filters-shared), the groups that need no new data:
// Status and Payment. "Show N jobs" counts the picked filters; Show applies them.
import { type JobStatus, type PaymentMethod, tokens } from "@jovi/shared";
import { Button, type Choice, ChoiceChips, PageSection, SheetPage } from "@jovi/ui";
import { Modal, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SheetPage
        title={t("history.filterTitle")}
        action={{ label: t("history.filterCancel"), onPress: onClose }}
        bottomInset={bottom}
        footer={
          <>
            <Button onPress={onShow}>
              {count === null ? t("history.showAny") : filterCountLabel(count)}
            </Button>
            <Button variant="tertiary" onPress={() => onChange(resetHistoryFilters(picked))}>
              {t("history.reset")}
            </Button>
          </>
        }
      >
        <View style={{ gap: tokens.space[5] }}>
          <PageSection title={t("history.status")}>
            <ChoiceChips
              label={t("history.status")}
              choices={statusChoices}
              picked={pickedStatus(picked.statuses)}
              onPick={(value) => onChange({ ...picked, statuses: value ? statusesOf[value] : [] })}
            />
          </PageSection>
          <PageSection title={t("history.payment")}>
            <ChoiceChips
              label={t("history.payment")}
              choices={methodChoices}
              picked={picked.methods[0] ?? null}
              onPick={(value) => onChange({ ...picked, methods: value ? [value] : [] })}
            />
          </PageSection>
        </View>
      </SheetPage>
    </Modal>
  );
}
