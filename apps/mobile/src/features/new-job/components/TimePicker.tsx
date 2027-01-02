// The phone's own date and time picker for New job's When. Its Date carries the business's wall time
// (../when.ts), never the phone's. Closed without a pick, nothing is told.
import { Button, space, themed, useLook } from "@jovi/ui";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { type ReactElement, useState } from "react";
import { Modal, Platform, View } from "react-native";
import { t } from "../../../i18n";
import { androidClock, iosClock } from "../../picker-field";
import type { NewJobDraft } from "../form";
import { type LaterWhen, pickerDate, pickerMinimum, pickerOpensAt } from "../when";

type OnPick = (when: LaterWhen, picked: Date) => void;
/** An iPhone's picker while it is open. `minimum`: none for a time of today, it may start before now. */
type Opened = { when: LaterWhen; value: Date; minimum: Date | undefined };

/** Android has its own dialogs, and none for date and time: the day first, then the time on it. */
function openAndroid({ when, value, minimum }: Opened, onPick: OnPick) {
  const askTime = (day: Date) =>
    DateTimePickerAndroid.open({
      value: day,
      mode: "time",
      ...androidClock(),
      onValueChange: (_event, time) => onPick(when, time),
    });
  if (when === "today") {
    askTime(value);
    return;
  }
  DateTimePickerAndroid.open({
    value,
    mode: "date",
    ...(minimum && { minimumDate: minimum }),
    onValueChange: (_event, day) => askTime(day),
  });
}

export function useTimePicker(onPick: OnPick): {
  open: (draft: NewJobDraft, choice: { when: LaterWhen; timeZone: string }) => void;
  element: ReactElement | null;
} {
  const styles = useStyles();
  const look = useLook();
  const [opened, setOpened] = useState<Opened | null>(null);
  const close = () => setOpened(null);
  return {
    open: (draft, { when, timeZone }) => {
      const now = new Date();
      const next: Opened = {
        when,
        value: pickerDate(pickerOpensAt(draft, { when, timeZone, now })),
        minimum: when === "scheduled" ? pickerMinimum(now, timeZone) : undefined,
      };
      if (Platform.OS === "ios") setOpened(next);
      else openAndroid(next, onPick);
    },
    element: opened ? (
      <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <View style={styles.sheet}>
          <DateTimePicker
            value={opened.value}
            mode={opened.when === "today" ? "time" : "datetime"}
            display={opened.when === "today" ? "spinner" : "inline"}
            minuteInterval={15}
            themeVariant={look}
            {...iosClock()}
            {...(opened.minimum && { minimumDate: opened.minimum })}
            onValueChange={(_event, value) => setOpened({ ...opened, value })}
          />
          <View style={styles.actions}>
            <Button variant="tertiary" onPress={close}>
              {t("newJob.cancel")}
            </Button>
            <Button
              onPress={() => {
                onPick(opened.when, opened.value);
                close();
              }}
            >
              {t("newJob.done")}
            </Button>
          </View>
        </View>
      </Modal>
    ) : null,
  };
}

const useStyles = themed((colors) => ({
  sheet: { flex: 1, gap: space.lg, padding: space.xl, backgroundColor: colors.bg.surface },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.md },
}));
