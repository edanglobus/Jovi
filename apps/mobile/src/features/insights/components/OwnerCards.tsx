// The cards of a month of the business (B461, design/v4/insights/phone-insights.png). ../insights.ts says
// what shows.
import { tokens } from "@jovi/shared";
import {
  BarList,
  Button,
  ChartCard,
  ColumnChart,
  FormNote,
  GroupCard,
  HeatGrid,
  HeatLegend,
  ListRow,
  RunningChart,
  StatStrip,
  space,
} from "@jovi/ui";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { OwnerMonthBody } from "../insights";
import type { MoneyToActOnCard } from "../money-to-act-on";

interface OwnerCardsProps {
  body: OwnerMonthBody;
  toActOn: MoneyToActOnCard | null;
  onReadAgain: () => void;
}

export function OwnerCards({ body, toActOn, onReadAgain }: OwnerCardsProps) {
  const { stale, kept, numbers, went, jobTypes, techs, busy, parts } = body;
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint topic={kept.topic} title={kept.title} line={kept.line ?? undefined}>
        <RunningChart {...kept.chart} />
      </ChartCard>
      {numbers ? <StatStrip items={numbers} /> : null}
      {toActOn ? <ToActOn card={toActOn} onReadAgain={onReadAgain} /> : null}
      <ChartCard topic={went.topic} title={went.title}>
        <ColumnChart isStacked columns={went.columns} legend={went.legend} />
      </ChartCard>
      {jobTypes ? (
        <ChartCard topic={jobTypes.topic} title={jobTypes.title}>
          <BarList rows={jobTypes.rows} top={jobTypes.rows.map(({ id }) => id)} />
        </ChartCard>
      ) : null}
      {techs ? <Techs techs={techs} /> : null}
      {busy ? (
        <ChartCard topic={busy.topic} title={busy.title}>
          <HeatGrid columns={busy.columns} rows={busy.rows} />
          <HeatLegend from={t("insights.quiet")} to={t("insights.busy")} />
        </ChartCard>
      ) : null}
      {parts.length > 0 ? (
        <GroupCard>
          {parts.map(({ id, title, line, href }) => (
            <ListRow key={id} title={title} line={line} onPress={() => router.push(href)} />
          ))}
        </GroupCard>
      ) : null}
    </>
  );
}

/** Its rows open nothing yet (B592, B589). */
function ToActOn({ card, onReadAgain }: { card: MoneyToActOnCard; onReadAgain: () => void }) {
  const { title, rows, note, retry } = card;
  return (
    <GroupCard {...(title && { title })} {...(note && { note })}>
      {rows.map(({ id, ...row }) => (
        <ListRow
          key={id}
          {...row}
          {...(retry && {
            end: (
              <Button variant="secondary" size="sm" onPress={onReadAgain}>
                {retry}
              </Button>
            ),
          })}
        />
      ))}
    </GroupCard>
  );
}

function Techs({ techs }: { techs: NonNullable<OwnerMonthBody["techs"]> }) {
  return (
    <ChartCard topic={techs.topic} title={techs.title}>
      <View>
        {techs.rows.map(({ id, title, line, amount, avatar, href }) => (
          <View key={id} style={styles.line}>
            <ListRow
              style={styles.row}
              title={title}
              line={line}
              amount={amount}
              {...(avatar && { avatar })}
              {...(href && { onPress: () => router.push(href) })}
            />
          </View>
        ))}
      </View>
    </ChartCard>
  );
}

const styles = StyleSheet.create({
  line: { borderTopWidth: 1, borderColor: tokens.color.semantic.border.default },
  // The row's own sides: its words start where the card's title does.
  row: { marginHorizontal: -space.lg },
});
