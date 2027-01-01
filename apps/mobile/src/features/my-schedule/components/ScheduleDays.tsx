// My schedule in the new look (B949, design/v4/servlex-look): the week, the businesses, then the days. A press on a day
// brings it into view. What it says is in ../schedule-look.ts.
import { type MySchedule, type ScheduleJob, tokens } from "@jovi/shared";
import {
  closeSwipedRow,
  DayDots,
  FilterChips,
  FormNote,
  GapRow,
  JobRow,
  LoadingRows,
  StepGroup,
} from "@jovi/ui";
import { type ComponentRef, type ReactNode, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useWorks } from "../hooks/use-works";
import { type LookGroup, scheduleLook } from "../schedule-look";

// A chip has an id; this stands for every business.
const ALL = "all";

export function ScheduleDays({
  schedule,
  earlier,
  businessId,
  onBusiness,
  note,
  reminder,
  onOpen,
}: {
  schedule: MySchedule;
  earlier: readonly ScheduleJob[] | undefined;
  /** Null: every business. */
  businessId: string | null;
  onBusiness: (businessId: string | null) => void;
  /** No connection: over the last read. */
  note: ReactNode;
  reminder: string | null;
  onOpen: (job: ScheduleJob) => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const works = useWorks([...(earlier ?? []), ...schedule.jobs]);
  const [picked, setPicked] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef(new Map<string, number>()).current;
  /** A day with no jobs gets its place only once it is pressed. */
  const waits = useRef<string | null>(null);
  const { days, groups } = scheduleLook({
    schedule,
    businessId,
    earlier,
    works,
    picked,
    now: new Date(),
  });
  const goTo = (y: number) => scroll.current?.scrollTo({ y, animated: true });
  const pick = (day: string) => {
    setPicked(day);
    const top = groups.some(({ id }) => id === day) ? tops.get(day) : undefined;
    if (top === undefined) waits.current = day;
    else goTo(top);
  };
  const place = (id: string, top: number) => {
    tops.set(id, top);
    if (waits.current !== id) return;
    waits.current = null;
    goTo(top);
  };
  return (
    <View style={styles.page}>
      {note}
      <DayDots label={t("mySchedule.days")} days={days} onPick={pick} />
      {schedule.businesses.length > 1 ? (
        <FilterChips
          label={t("mySchedule.pickBusiness")}
          chips={[
            { id: ALL, label: t("mySchedule.all"), on: businessId === null },
            ...schedule.businesses.map(({ id, name }) => ({
              id,
              label: name,
              on: id === businessId,
            })),
          ]}
          onPress={(id) => onBusiness(id === ALL ? null : id)}
        />
      ) : null}
      <ScrollView
        ref={scroll}
        onScrollBeginDrag={closeSwipedRow}
        contentContainerStyle={{ gap: tokens.space[4], paddingBottom: bottom + tokens.space[6] }}
      >
        {groups.map((group) => (
          <View
            key={group.id}
            onLayout={({ nativeEvent }) => place(group.id, nativeEvent.layout.y)}
          >
            <Day group={group} onOpen={onOpen} />
          </View>
        ))}
        {reminder ? <FormNote>{reminder}</FormNote> : null}
      </ScrollView>
    </View>
  );
}

function Day({ group, onOpen }: { group: LookGroup; onOpen: (job: ScheduleJob) => void }) {
  const { title, color, end, rows } = group;
  return (
    <StepGroup title={title} color={color} {...(end && { end })}>
      {rows.map((row) =>
        row.kind === "gap" ? (
          <GapRow key={row.id} text={row.text} />
        ) : (
          <JobRow
            key={row.id}
            title={row.title}
            line={row.line}
            end={row.end}
            onPress={() => onOpen(row.job)}
          />
        ),
      )}
    </StepGroup>
  );
}

/** Until the first read is there. */
export function ScheduleLoading() {
  return (
    <View accessible aria-busy aria-label={t("mySchedule.loading")} style={styles.page}>
      <StepGroup title={t("search.group.today")} color="accepted">
        <LoadingRows rows={2} />
      </StepGroup>
      <StepGroup title={t("search.group.tomorrow")} color="accepted">
        <LoadingRows rows={2} />
      </StepGroup>
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, gap: tokens.space[4] } });
