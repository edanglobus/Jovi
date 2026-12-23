// Employers compared (B462, design/v4/insights/phone-my-month-employers.png). ../compare.ts says what
// shows: never a total of two.
import { BarList, ChartCard, ColumnChart, CompareTable, FormNote, NumberColumns } from "@jovi/ui";
import type { CompareBody } from "../compare";

export function CompareCards({ body }: { body: CompareBody }) {
  const { stale, earned, sameJob, toSettle, months } = body;
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint amount={false} topic={earned.topic} title={earned.title}>
        <NumberColumns columns={earned.employers} />
      </ChartCard>
      {sameJob ? (
        <ChartCard topic={sameJob.topic} title={sameJob.title}>
          <CompareTable columns={sameJob.columns} rows={sameJob.rows} />
        </ChartCard>
      ) : null}
      {toSettle ? (
        <ChartCard topic={toSettle.topic} title={toSettle.title}>
          <BarList
            rows={toSettle.rows.map(({ id, title, line, amount }) => ({
              id,
              label: title,
              value: amount,
              ...(line && { line }),
            }))}
          />
        </ChartCard>
      ) : null}
      <ChartCard topic={months.topic} title={months.title}>
        {months.charts.map(({ id, columns, legend }) => (
          <ColumnChart key={id} columns={columns} legend={legend} />
        ))}
      </ChartCard>
    </>
  );
}
