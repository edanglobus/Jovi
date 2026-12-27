// The day of the whole team at a glance: a line per tech, a bar per job, the time now across them. A press on a
// tech lists only their jobs. What it says is in ../day-list.ts.
// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
import { type DayBar, tokens } from "@jovi/shared";
import { PressArea, themed } from "@jovi/ui";
import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { t } from "../../../i18n";
import { EVERYONE } from "../calendar";
import type { Board, BoardLine } from "../day-list";

/** "Dana B." at normal text. */
const NAME_WIDTH = 72;
/** With more, the rest wait for a press, so the jobs under it stay near. */
const MOST = 6;
const BAR_HEIGHT = 22;

export function TechBoard({ board, onPick }: { board: Board; onPick: (id: string) => void }) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const [showsAll, setShowsAll] = useState(false);
  const { hours, lines, now } = board;
  const name = { width: NAME_WIDTH * fontScale };
  const hasMore = lines.length > MOST;
  // The picked one always shows, also when it is past the first ones.
  const shown =
    hasMore && !showsAll ? lines.filter((line, index) => index < MOST - 1 || line.isPicked) : lines;
  const isPicked = lines.some((line) => line.isPicked);
  return (
    <View role="group" aria-label={t("calendar.techs")} style={styles.card}>
      <View style={styles.head}>
        <View style={name}>
          {isPicked ? (
            <PressArea role="button" hitSlop={12} onPress={() => onPick(EVERYONE)}>
              <Text numberOfLines={1} style={styles.everyone}>
                {t("calendar.everyone")}
              </Text>
            </PressArea>
          ) : null}
        </View>
        <View aria-hidden style={styles.track}>
          {hours.map(({ text, at }) => (
            <Text
              key={text}
              numberOfLines={1}
              maxFontSizeMultiplier={1}
              style={[styles.hour, { start: `${at}%` }]}
            >
              {text}
            </Text>
          ))}
        </View>
      </View>
      {shown.map((line) => (
        <Line
          key={line.techId ?? "none"}
          line={line}
          hours={hours}
          now={now}
          name={name}
          onPick={onPick}
        />
      ))}
      {hasMore ? (
        <PressArea role="button" onPress={() => setShowsAll(!showsAll)} style={styles.more}>
          <Text style={styles.everyone}>
            {showsAll ? t("calendar.fewerTechs") : t("calendar.allTechs", { count: lines.length })}
          </Text>
        </PressArea>
      ) : null}
    </View>
  );
}

function Line({
  line,
  hours,
  now,
  name,
  onPick,
}: {
  line: BoardLine;
  hours: Board["hours"];
  now: number | null;
  name: { width: number };
  onPick: (id: string) => void;
}) {
  const styles = useStyles();
  const { techId, isPicked } = line;
  const words = (
    <>
      <Text
        numberOfLines={1}
        style={[
          styles.name,
          name,
          techId === null && styles.noTech,
          line.isOff && styles.offName,
          isPicked && styles.pickedName,
        ]}
      >
        {line.name}
      </Text>
      <View style={[styles.track, styles.hours]}>
        {hours.map(({ text, at }) => (
          <View key={text} style={[styles.tick, { start: `${at}%` }]} />
        ))}
        {line.isOff && line.bars.length === 0 ? (
          <Text style={styles.off}>{t("calendar.off")}</Text>
        ) : null}
        {line.bars.map((bar) => (
          <Bar key={bar.id} bar={bar} />
        ))}
        {now === null ? null : <View style={[styles.now, { start: `${now}%` }]} />}
      </View>
    </>
  );
  if (techId === null) {
    return (
      <View accessible aria-label={line.label} style={styles.line}>
        {words}
      </View>
    );
  }
  return (
    <Pressable
      role="button"
      aria-label={line.label}
      aria-selected={isPicked}
      onPress={() => onPick(isPicked ? EVERYONE : techId)}
      style={({ pressed }) => [
        styles.line,
        isPicked && styles.picked,
        pressed && !isPicked && styles.pressed,
      ]}
    >
      {words}
    </Pressable>
  );
}

function Bar({ bar }: { bar: DayBar }) {
  const looks = useLooks();
  const styles = useStyles();
  const height = BAR_HEIGHT / bar.of;
  return (
    <View
      style={[
        styles.bar,
        looks[bar.look],
        {
          start: `${bar.start}%`,
          width: `${bar.width}%`,
          height: height - (bar.of > 1 ? 1 : 0),
          marginTop: bar.lane * height,
        },
      ]}
    />
  );
}

const LINE_HEIGHT = 44;

const useStyles = themed((colors) => ({
  card: {
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: tokens.radius.phoneCard,
    backgroundColor: colors.bg.surface,
    overflow: "hidden",
  },
  head: { flexDirection: "row", alignItems: "center", height: 32, paddingHorizontal: 14 },
  track: { flex: 1, height: 16 },
  hour: {
    ...tokens.text.caption,
    position: "absolute",
    fontSize: 11,
    lineHeight: 16,
    color: colors.text.tertiary,
  },
  everyone: { ...tokens.text.caption, fontWeight: "600", color: colors.text.link },
  more: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: LINE_HEIGHT,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  picked: { backgroundColor: colors.bg.brandSubtle },
  pressed: { backgroundColor: colors.bg.selected },
  name: {
    ...tokens.text.bodySmall,
    fontWeight: "500",
    paddingEnd: tokens.space[2],
    color: colors.text.primary,
  },
  noTech: { color: colors.status.warning },
  offName: { color: colors.text.tertiary },
  pickedName: { fontWeight: "600", color: colors.text.link },
  hours: { height: LINE_HEIGHT },
  off: { ...tokens.text.caption, lineHeight: LINE_HEIGHT, color: colors.text.tertiary },
  tick: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: colors.bg.selected,
  },
  bar: {
    position: "absolute",
    top: (LINE_HEIGHT - BAR_HEIGHT) / 2,
    minWidth: 6,
    borderWidth: 1,
    borderRadius: 5,
  },
  now: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: colors.text.primary,
  },
}));

const useLooks = themed((colors) => ({
  needs_tech: {
    borderStyle: "dashed",
    borderColor: colors.status.warning,
    backgroundColor: colors.bg.surface,
  },
  active: { borderColor: colors.border.brand, backgroundColor: colors.border.brand },
  open: { borderColor: colors.text.quaternary, backgroundColor: colors.text.quaternary },
  done: { borderColor: colors.bg.selected, backgroundColor: colors.bg.selected },
}));
