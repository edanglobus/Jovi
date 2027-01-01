// The calendar page in the new look (B909, design/v4/servlex-look/6-jobs.webp): what stands over the hours, then the
// day with a column for each tech. What it says is in ../day-grid.ts.
import { Button, DayGrid, space } from "@jovi/ui";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { ThingCard } from "../../brand";
import { dayGrid } from "../day-grid";
import { addSlot, type DayView, freeDay } from "../day-list";
import { newJobParams, type Slot } from "../slot";

export function GridPage({
  view,
  me,
  note,
  children,
}: {
  /** Null: the day can't show now. */
  view: DayView | null;
  me: string;
  /** Loading, an error, or that the jobs may be old. */
  note: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const onSlot = (slot: Slot) => router.push({ pathname: "/new-job", params: newJobParams(slot) });
  const grid = view && dayGrid(view, me, { onOpen: (route) => router.push(route), onSlot });
  const free = view && freeDay(view);
  if (!view || !grid || free) {
    return (
      <ScrollView
        style={styles.page}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
      >
        {children}
        {note}
        {free ? <FreeDay day={free} onSlot={onSlot} /> : null}
      </ScrollView>
    );
  }
  const slot = addSlot(view);
  return (
    <View style={styles.page}>
      {/* Old jobs must say so. */}
      {note ? <View style={styles.note}>{note}</View> : null}
      <DayGrid
        // Another day opens at its own first job.
        key={view.day}
        {...grid}
        bottomInset={bottom + space.xxl}
        before={children}
        after={
          slot ? (
            <Button size="md" variant="secondary" icon="plus" onPress={() => onSlot(slot)}>
              {t("calendar.add")}
            </Button>
          ) : null
        }
      />
    </View>
  );
}

function FreeDay({
  day: { title, body, slot },
  onSlot,
}: {
  day: NonNullable<ReturnType<typeof freeDay>>;
  onSlot: (slot: Slot) => void;
}) {
  return (
    <ThingCard thing="van" title={title} body={body}>
      {slot ? (
        <Button icon="plus" onPress={() => onSlot(slot)}>
          {t("newJob.title")}
        </Button>
      ) : null}
    </ThingCard>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges: the hours run to them.
  page: { flex: 1, marginHorizontal: -space.lg },
  note: { paddingHorizontal: space.lg, paddingBottom: space.md },
  content: { gap: space.md, paddingHorizontal: space.lg },
});
