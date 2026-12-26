// A day with no jobs (design/v4/empty-states/phone-calendar.png): what to do, then the hours. A free one opens
// New job then.
import { tokens } from "@jovi/shared";
import { EmptyRow, GroupCard, themed } from "@jovi/ui";
import type { Href } from "expo-router";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { t } from "../../../i18n";
import type { emptyDay, FreeHour } from "../day-list";
import { newJobParams } from "../slot";

export function EmptyDay({
  day,
  onOpen,
}: {
  day: NonNullable<ReturnType<typeof emptyDay>>;
  onOpen: (route: Href) => void;
}) {
  return (
    <>
      {day.note ? (
        <GroupCard>
          <EmptyRow icon="calendar" title={day.note.title} body={day.note.body} />
        </GroupCard>
      ) : null}
      <View>
        {day.hours.map((hour) => (
          <Hour key={hour.label} hour={hour} onOpen={onOpen} />
        ))}
      </View>
    </>
  );
}

function Hour({
  hour: { label, slot },
  onOpen,
}: {
  hour: FreeHour;
  onOpen: (route: Href) => void;
}) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const column = { minWidth: LABEL * fontScale };
  const words = (
    <>
      <View style={[styles.column, column]}>
        <Text style={[styles.label, slot && styles.free]}>{label}</Text>
      </View>
      <View style={styles.line} />
    </>
  );
  if (!slot) return <View style={styles.hour}>{words}</View>;
  return (
    <Pressable
      role="button"
      aria-label={t("calendar.addAt", { time: label })}
      onPress={() => onOpen({ pathname: "/new-job", params: newJobParams(slot) })}
      style={({ pressed }) => [styles.hour, pressed && styles.pressed]}
    >
      {words}
    </Pressable>
  );
}

/** "10 AM" at normal text. */
const LABEL = 54;

const useStyles = themed((colors) => ({
  hour: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[3],
    minHeight: 46,
    borderRadius: tokens.radius.control,
  },
  pressed: { backgroundColor: colors.bg.selected },
  column: { alignItems: "flex-end" },
  label: { ...tokens.text.bodySmall, color: colors.text.quaternary },
  free: { color: colors.text.secondary },
  line: { flex: 1, height: 1, backgroundColor: colors.border.default },
}));
