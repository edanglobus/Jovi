// One tech's month (B461, design/v4/insights/phone-one-tech.png). ../insights.ts says what shows.
import { BarList, ChartCard, ColumnChart, FormNote } from "@jovi/ui";
import type { TechBody } from "../insights";

export function TechCards({ body }: { body: TechBody }) {
  const { stale, kept, team, months, jobTypes } = body;
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint topic={kept.topic} title={kept.title} line={kept.line} />
      {team ? (
        <ChartCard topic={team.topic} title={team.title}>
          <BarList rows={team.rows} top={team.rows.map(({ id }) => id)} />
        </ChartCard>
      ) : null}
      <ChartCard topic={months.topic} title={months.title}>
        <ColumnChart columns={months.columns} />
      </ChartCard>
      {jobTypes ? (
        <ChartCard topic={jobTypes.topic} title={jobTypes.title}>
          <BarList rows={jobTypes.rows} top={jobTypes.top} />
        </ChartCard>
      ) : null}
    </>
  );
}
