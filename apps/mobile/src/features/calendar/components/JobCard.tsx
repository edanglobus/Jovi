// One job of the day: its start beside a card with the customer, one line, and the tech or Assign at the end
// (design/v4/calendar-customers/phone-calendar.png). The words come from ../day-list.ts.
import { tokens } from "@jovi/shared";
import { Avatar, Button, themed } from "@jovi/ui";
import type { Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import type { JobEnd, JobRow } from "../day-list";
import { TimeRow } from "./TimeRow";

/** The least room the words keep beside Assign; with less, it goes under them. */
const WORDS = 130;

export function JobCard({ row, onOpen }: { row: JobRow; onOpen: (route: Href) => void }) {
  const styles = useStyles();
  const looks = useLooks();
  const { end, look, opens } = row;
  const { fontScale } = useWindowDimensions();
  const room = { flexBasis: WORDS * fontScale };
  return (
    <TimeRow time={row.time} half={row.half}>
      <View style={[styles.card, looks[look]]}>
        {/* A button inside a button can't be reached by VoiceOver, so Assign is beside the words. */}
        <Words row={row} onPress={opens ? () => onOpen(opens) : undefined} style={room} />
        {end?.kind === "assign" ? (
          <View style={styles.assign}>
            <Button
              size="sm"
              variant="secondary"
              aria-label={end.name}
              onPress={() => onOpen(end.route)}
            >
              {end.label}
            </Button>
          </View>
        ) : null}
      </View>
    </TimeRow>
  );
}

const techOf = (end: JobEnd | null) => (end?.kind === "tech" ? end.name : null);

function Words({
  row,
  onPress,
  style,
}: {
  row: JobRow;
  onPress: (() => void) | undefined;
  style: { flexBasis: number };
}) {
  const styles = useStyles();
  const tones = useTones();
  const tech = techOf(row.end);
  const { fontScale } = useWindowDimensions();
  const spoken = [`${row.time} ${row.half}`.trim(), row.name, row.about, row.line, row.status, tech]
    .filter(Boolean)
    .join(", ");
  const words: ReactNode = (
    <>
      <View style={styles.text}>
        {/* Large text goes on under itself: nothing is cut then. */}
        <Text
          numberOfLines={fontScale > 1 ? undefined : 1}
          style={[styles.name, row.look === "closed" && styles.closedName]}
        >
          {row.name}
          {row.about ? <Text style={styles.about}>{`, ${row.about}`}</Text> : null}
        </Text>
        <View style={styles.line}>
          {row.dot ? <View style={styles.dot} /> : null}
          <Text style={[styles.lineText, tones[row.tone]]}>{row.line}</Text>
        </View>
        {row.status ? <Text style={styles.status}>{row.status}</Text> : null}
      </View>
      {tech ? <Avatar name={tech} /> : null}
    </>
  );
  return onPress ? (
    <Pressable
      role="button"
      aria-label={spoken}
      onPress={onPress}
      style={({ pressed }) => [styles.words, style, pressed && styles.pressed]}
    >
      {words}
    </Pressable>
  ) : (
    <View accessible aria-label={spoken} style={[styles.words, style]}>
      {words}
    </View>
  );
}

const DOT = 8;

const useStyles = themed((colors) => ({
  card: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    minHeight: 64,
    borderWidth: 1,
    borderRadius: tokens.radius.sheet,
    overflow: "hidden",
  },
  words: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[3],
    minHeight: 62,
    paddingHorizontal: 14,
    paddingVertical: tokens.space[2],
  },
  pressed: { backgroundColor: colors.bg.selected },
  text: { flex: 1 },
  name: { ...tokens.text.body, fontWeight: "600", color: colors.text.primary },
  about: { fontWeight: "400", color: colors.text.secondary },
  closedName: { fontWeight: "500", color: colors.text.secondary },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  lineText: { ...tokens.text.bodySmall, flexShrink: 1 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.status.danger },
  status: { ...tokens.text.bodySmall, fontWeight: "600", color: colors.text.link },
  assign: { marginStart: "auto", paddingEnd: 14, paddingVertical: tokens.space[1] },
}));

const useLooks = themed((colors) => ({
  active: { borderColor: colors.border.brand, backgroundColor: colors.bg.brandSubtle },
  open: { borderColor: colors.border.default, backgroundColor: colors.bg.surface },
  needsTech: {
    borderStyle: "dashed",
    borderColor: colors.status.warning,
    backgroundColor: colors.bg.surface,
  },
  closed: { borderColor: colors.border.default, backgroundColor: colors.bg.page },
}));

const useTones = themed((colors) => ({
  neutral: { color: colors.text.tertiary },
  warning: { color: colors.status.warning },
  good: { color: colors.status.success },
  error: { color: colors.status.danger },
}));
