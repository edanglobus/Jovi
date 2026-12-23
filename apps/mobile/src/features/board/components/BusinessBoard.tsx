// One business's board (design Today & Dispatch / Today): needs you, in progress, later today,
// closed today with the day's revenue. Empty, loading, failed and offline states included.
// In progress and Later today jobs open Job actions, then the cancel reason sheet (B220).
import { type BoardJob, type Cents, formatMoney } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { whoTakesItRoute } from "../../who-takes-it";
import { boardSections, isEmptyBoard, type RowKind } from "../board";
import { opensJobActions } from "../cancel";
import { useBoard } from "../hooks/use-board";
import { BoardJobActions } from "./BoardJobActions";
import { BoardJobRow } from "./BoardJobRow";

const sections: {
  kind: RowKind;
  title: "board.needsYou" | "board.inProgress" | "board.later" | "board.closed";
  hint?: "board.needsYouHint" | "board.inProgressHint";
}[] = [
  { kind: "needsYou", title: "board.needsYou", hint: "board.needsYouHint" },
  { kind: "inProgress", title: "board.inProgress", hint: "board.inProgressHint" },
  { kind: "later", title: "board.later" },
  { kind: "closed", title: "board.closed" },
];

export function BusinessBoard({ businessId }: { businessId: string }) {
  const { board, state, unavailableIds } = useBoard(businessId);
  const businesses = useSignedIn()?.businesses ?? {};
  const [picked, setPicked] = useState<BoardJob | null>(null);

  if (state !== "ready" || !board.data) {
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>
          {state === "loading"
            ? t("board.loading")
            : state === "offline"
              ? t("board.offline")
              : t("board.failed")}
        </Text>
        {state === "loading" ? null : (
          <Button variant="tinted" label={t("board.retry")} onPress={() => void board.refetch()} />
        )}
      </View>
    );
  }

  const data = board.data;
  if (isEmptyBoard(data)) {
    return (
      <View style={styles.card}>
        <Text style={styles.headline}>{t("board.empty")}</Text>
        <Text style={styles.muted}>{t("board.emptyBody")}</Text>
        <Button
          variant="accent"
          label={t("board.createJob")}
          onPress={() => router.push("/new-job")}
        />
      </View>
    );
  }

  // Minutes count from the last read, so they move with each refresh.
  const now = new Date(board.dataUpdatedAt);
  const lists = boardSections(data);
  const assignPress = (job: BoardJob) => {
    const route = whoTakesItRoute(job, businessId, businesses);
    return route ? () => router.push(route) : undefined;
  };
  return (
    <View style={styles.box}>
      {sections.map(({ kind, title, hint }) =>
        lists[kind].length === 0 ? null : (
          <View key={kind} style={styles.section}>
            <Text accessibilityRole="header" style={styles.headline}>
              {t(title)}
            </Text>
            {kind === "closed" ? (
              <Text style={styles.muted}>
                {t("board.revenue", { amount: formatMoney(data.revenueCents as Cents) })}
              </Text>
            ) : hint ? (
              <Text style={styles.muted}>{t(hint)}</Text>
            ) : null}
            {lists[kind].map((job) => (
              <BoardJobRow
                key={job.id}
                job={job}
                kind={kind}
                now={now}
                timeZone={data.timeZone}
                unavailableIds={unavailableIds}
                onPress={opensJobActions(kind) ? () => setPicked(job) : undefined}
                onAssign={assignPress(job)}
              />
            ))}
          </View>
        ),
      )}
      <BoardJobActions businessId={businessId} picked={picked} onClose={() => setPicked(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xxl },
  section: { gap: space.sm },
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
