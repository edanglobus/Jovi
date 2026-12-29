// One employer's month (B462, design/v4/insights/phone-my-month.png). ../my-month.ts says what shows.
import {
  BarList,
  ChartCard,
  ColumnChart,
  FormNote,
  GroupCard,
  ListRow,
  MonthGrid,
  RunningChart,
  StatStrip,
} from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import type { MonthBody } from "../my-month";

export function MonthCards({
  body,
  week,
}: {
  body: MonthBody;
  /** On Money, after the month: this week. */
  week?: ReactNode;
}) {
  const { stale, earned, toSettle, days, numbers, jobTypes, months, firstJobs } = body;
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint topic={earned.topic} title={earned.title} line={earned.lines.join("\n")}>
        {earned.chart ? <RunningChart {...earned.chart} /> : null}
      </ChartCard>
      {toSettle ? <SettleRow row={toSettle} /> : null}
      {week}
      {days ? <Days days={days} /> : null}
      {numbers ? <StatStrip items={numbers} /> : null}
      {jobTypes ? (
        <ChartCard topic={jobTypes.topic} title={jobTypes.title}>
          <BarList rows={jobTypes.rows} top={jobTypes.top} />
        </ChartCard>
      ) : null}
      {months ? (
        <ChartCard topic={months.topic} title={months.title}>
          <ColumnChart columns={months.columns} />
        </ChartCard>
      ) : null}
      {firstJobs ? (
        <GroupCard title={firstJobs.title} note={firstJobs.note}>
          {firstJobs.rows.map(({ id, ...row }) => (
            <ListRow key={id} {...row} />
          ))}
        </GroupCard>
      ) : null}
    </>
  );
}

function SettleRow({ row }: { row: NonNullable<MonthBody["toSettle"]> }) {
  const { title, line, date, href } = row;
  return (
    <GroupCard>
      <ListRow
        {...(date && { date })}
        title={title}
        line={line}
        onPress={() => router.dismissTo(href)}
      />
    </GroupCard>
  );
}

function Days({ days }: { days: NonNullable<MonthBody["days"]> }) {
  const { topic, title, cells, ...grid } = days;
  return (
    <ChartCard topic={topic} title={title}>
      <MonthGrid
        {...grid}
        days={cells.map(({ href, ...cell }) => ({
          ...cell,
          ...(href && { onPress: () => router.push(href) }),
        }))}
      />
    </ChartCard>
  );
}
