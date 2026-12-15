// One job on the board: a card for jobs that need the owner, a row for the rest (design Today).
import { type BoardJob, type Cents, DEFAULT_LOCALE, formatDate, formatMoney } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { elapsedText, inProgressDetail } from "../board";

export type RowKind = "needsYou" | "inProgress" | "later" | "closed";

function detail(
  job: BoardJob,
  kind: RowKind,
  timeZone: string,
  unavailableIds: readonly string[],
): string {
  switch (kind) {
    case "needsYou":
      return job.offeredTo > 0
        ? t("board.offeredTo", { count: job.offeredTo })
        : t("board.notSent");
    case "inProgress":
      return inProgressDetail(job, unavailableIds);
    case "later":
      return job.scheduledAt
        ? formatDate(job.scheduledAt, { locale: DEFAULT_LOCALE, timeZone, show: "time" })
        : "";
    case "closed":
      return job.status === "done" && job.amountCents !== null
        ? t("board.doneFor", { amount: formatMoney(job.amountCents as Cents) })
        : t("board.canceled");
  }
}

export function BoardJobRow({
  job,
  kind,
  now,
  timeZone,
  unavailableIds,
  onPress,
}: {
  job: BoardJob;
  kind: RowKind;
  now: Date;
  timeZone: string;
  /** Techs who turned new offers off (B149); marked on In progress rows. */
  unavailableIds: readonly string[];
  /** In progress and Later today rows open Job actions (B220). */
  onPress?: (() => void) | undefined;
}) {
  if (kind === "needsYou") {
    return (
      <View style={styles.card}>
        <View style={styles.pill}>
          <Text style={styles.pillText}>
            {t("board.noTechYet", { time: elapsedText(job.since, now) })}
          </Text>
        </View>
        <Text style={styles.title}>{job.jobType.name}</Text>
        <Text style={styles.muted}>{detail(job, kind, timeZone, unavailableIds)}</Text>
      </View>
    );
  }
  const words = detail(job, kind, timeZone, unavailableIds);
  const inside = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{job.jobType.name}</Text>
        <Text style={styles.muted}>{words}</Text>
      </View>
      {kind === "inProgress" ? (
        <Text style={styles.time}>{elapsedText(job.since, now)}</Text>
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{inside}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("board.openJob", { title: job.jobType.name, detail: words })}
      style={styles.row}
      onPress={onPress}
    >
      {inside}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  pill: {
    alignSelf: "flex-start",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.warningSoft,
  },
  pillText: { ...textStyles.subhead, color: colors.warning },
  title: { ...textStyles.title2, color: colors.ink },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  rowText: { flex: 1, gap: space.xs },
  rowTitle: { ...textStyles.headline, color: colors.ink },
  time: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
