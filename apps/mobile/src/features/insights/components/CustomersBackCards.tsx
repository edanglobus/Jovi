// The cards of Customers who come back (B465, design/v4/insights/phone-returning-customers.png).
// ../customers-back.ts says what shows.
import {
  BarList,
  Button,
  ChartCard,
  ColumnChart,
  FormNote,
  ListRow,
  RunningChart,
  StatStrip,
  space,
  TextLink,
} from "@jovi/ui";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import type { CustomersBody } from "../customers-back";
import { CallRow } from "./CallRow";
import { ChartRows } from "./ChartRows";

interface CardsProps {
  body: CustomersBody;
  isReadingList: boolean;
  onReadAgain: () => void;
}

export function CustomersBackCards({ body, ...list }: CardsProps) {
  const { stale, kept, numbers, call, share, types, techs, best } = body;
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard tint topic={kept.topic} title={kept.title} line={kept.line}>
        <RunningChart {...kept.chart} />
      </ChartCard>
      <StatStrip items={numbers} />
      {call ? <ToCallAgain call={call} {...list} /> : null}
      <ChartCard topic={share.topic} title={share.title}>
        <ColumnChart isStacked columns={share.columns} legend={share.legend} />
      </ChartCard>
      {[types, techs].map(({ topic, title, rows, top }) => (
        <ChartCard key={topic ?? title} topic={topic} title={title}>
          {rows.length > 0 ? <BarList rows={rows} top={top} /> : null}
        </ChartCard>
      ))}
      {best ? (
        <ChartCard topic={best.topic} title={best.title}>
          {best.rows.length > 0 ? (
            <ChartRows>
              {best.rows.map(({ id, ...row }) => (
                <ListRow key={id} {...row} avatar={row.title} />
              ))}
            </ChartRows>
          ) : null}
        </ChartCard>
      ) : null}
    </>
  );
}

function ToCallAgain({
  call,
  isReadingList,
  onReadAgain,
}: Omit<CardsProps, "body"> & { call: NonNullable<CustomersBody["call"]> }) {
  const { topic, title, rows, seeAll, note, retry } = call;
  return (
    <ChartCard topic={topic} title={title}>
      {note ? <FormNote>{note}</FormNote> : null}
      {retry ? (
        <Button variant="secondary" loading={isReadingList} onPress={onReadAgain}>
          {retry}
        </Button>
      ) : null}
      {rows.length > 0 ? (
        <ChartRows>
          {rows.map((row) => (
            <CallRow key={row.id} customer={row} />
          ))}
          {seeAll ? (
            <View key="all" style={styles.all}>
              <TextLink role="link" onPress={() => router.push("/insights/call-again")}>
                {seeAll}
              </TextLink>
            </View>
          ) : null}
        </ChartRows>
      ) : null}
    </ChartCard>
  );
}

const styles = StyleSheet.create({
  all: { alignItems: "flex-start", paddingHorizontal: space.lg, paddingTop: space.lg },
});
