// One week by day (B462, design/v4/insights/phone-my-week.png). ../my-week.ts says what shows.
import { ChartCard, ColumnChart, FormNote, GroupCard, ListRow, space } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import type { WeekBody } from "../my-week";

export function WeekCards({ body: { stale, earned, days } }: { body: WeekBody }) {
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint topic={earned.topic} title={earned.title} line={earned.line}>
        <View style={styles.chart}>
          <ColumnChart columns={earned.columns} />
        </View>
      </ChartCard>
      {days.map(({ id, title, amount, rows }) => (
        <GroupCard key={id} title={title} amount={amount}>
          {rows.map(({ id: jobId, ...row }) => (
            <ListRow key={jobId} {...row} />
          ))}
        </GroupCard>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  chart: { paddingHorizontal: space.lg, paddingBottom: space.lg },
});
