// A day or time field (Edit job, B273; a tech's days off, B624): a box that opens the phone's own picker.
// Its Date carries the business's wall time (features/job-time), never the phone's zone.
import { tokens } from "@jovi/shared";
import { Button, ListRow, PressArea, radius, space, themed, useLook, WhiteCard } from "@jovi/ui";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { type ReactElement, useState } from "react";
import { Modal, Platform, Text, View } from "react-native";
import { t } from "../../i18n";
import { androidClock, iosClock } from "./picker-clock";

type Props = {
  label: string;
  text: string;
  mode: "date" | "time";
  /** The shown time as a picker Date. */
  value: Date;
  error: string | null;
  /** The first one that can be picked; left out: any. */
  minimum?: Date;
  onPick: (picked: Date) => void;
  /** A row of a card in the new look: its value is a gray pill at the end. */
  isRow?: boolean;
};

type PickerProps = Pick<Props, "mode" | "value" | "minimum" | "onPick"> & {
  /** Minutes between two times; left out: 15. Android always has every minute. */
  step?: 1 | 15;
};

/** The phone's own picker: a press calls `open`, and `element` stands beside what was pressed. */
export function usePhonePicker({ mode, value, minimum, onPick, step = 15 }: PickerProps): {
  open: () => void;
  element: ReactElement | null;
} {
  const styles = useStyles();
  const look = useLook();
  const [iosValue, setIosValue] = useState<Date | null>(null);
  const close = () => setIosValue(null);

  const open = () => {
    if (Platform.OS === "ios") {
      setIosValue(value);
      return;
    }
    DateTimePickerAndroid.open({
      value,
      mode,
      ...(mode === "time" && androidClock()),
      ...(minimum && { minimumDate: minimum }),
      onValueChange: (_event, picked) => onPick(picked),
    });
  };

  const element = iosValue ? (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={styles.sheet}>
        <DateTimePicker
          value={iosValue}
          mode={mode}
          display={mode === "date" ? "inline" : "spinner"}
          minuteInterval={step}
          themeVariant={look}
          {...(mode === "time" && iosClock())}
          {...(minimum && { minimumDate: minimum })}
          onValueChange={(_event, picked) => setIosValue(picked)}
        />
        <View style={styles.actions}>
          <Button variant="tertiary" onPress={close}>
            {t("newJob.cancel")}
          </Button>
          <Button
            onPress={() => {
              onPick(iosValue);
              close();
            }}
          >
            {t("newJob.done")}
          </Button>
        </View>
      </View>
    </Modal>
  ) : null;
  return { open, element };
}

export function PickerField({ label, text, error, isRow = false, ...picker }: Props) {
  const styles = useStyles();
  const { open, element } = usePhonePicker(picker);
  return (
    <View style={isRow ? null : styles.wrap}>
      {isRow ? (
        <PillRow {...{ label, text, error }} onPress={open} />
      ) : (
        <>
          <Text style={styles.label}>{label}</Text>
          <PressArea
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${text}`}
            onPress={open}
            style={[styles.box, error ? styles.boxError : null]}
          >
            <Text style={styles.value}>{text}</Text>
          </PressArea>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      )}
      {element}
    </View>
  );
}

/** "Starts", and what it is now in a gray pill that changes it. */
export function PillRow({
  label,
  text,
  error = null,
  isOpen,
  onPress,
}: {
  label: string;
  text: string;
  error?: string | null;
  /** The choices it opens are under the card. */
  isOpen?: boolean;
  onPress: () => void;
}) {
  return (
    <ListRow
      title={label}
      {...(error && { line: error, tone: "error" as const })}
      end={
        <WhiteCard>
          <Button
            variant="secondary"
            size="sm"
            aria-label={`${label}, ${text}`}
            {...(isOpen !== undefined && { "aria-expanded": isOpen })}
            onPress={onPress}
          >
            {text}
          </Button>
        </WhiteCard>
      }
    />
  );
}

const useStyles = themed((colors) => ({
  wrap: { gap: space.sm },
  label: { ...tokens.text.label, color: colors.text.tertiary },
  box: {
    minHeight: 54,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.md,
    backgroundColor: colors.bg.surface,
  },
  boxError: { borderColor: colors.status.danger },
  value: { ...tokens.text.body, color: colors.text.primary },
  error: { ...tokens.text.bodySmall, color: colors.status.danger },
  sheet: { flex: 1, gap: space.lg, padding: space.xl, backgroundColor: colors.bg.surface },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.md },
}));
