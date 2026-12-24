// One part of Insights (B461): what got away, areas, how they found you, or how they paid. ../insights.ts
// says what shows; this draws it.
import { BarList, ChartCard, FormNote } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import { useOwnerMonth } from "../hooks/use-owner-month";
import {
  type InsightsAccess,
  type InsightsPart,
  insightsAccess,
  monthOrNull,
  type PartBody,
  partOf,
  partPage,
} from "../insights";
import { InsightsScreen } from "./InsightsScreen";

export function InsightsPartScreen(props: { part: string; month: string | undefined }) {
  const signedIn = useSignedIn();
  const part = partOf(props.part, props.month);
  if (part === null) return <InsightsScreen />;
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  const access = insightsAccess(businesses);
  // Another person, business, part or month starts again.
  return (
    <Part
      key={`${userId}/${access?.businessId}/${part}/${props.month}`}
      {...{ userId, access, part, month: monthOrNull(props.month) }}
    />
  );
}

interface PartProps {
  userId: string;
  access: InsightsAccess | null;
  part: InsightsPart;
  month: string | null;
}

function Part({ userId, access, part, month }: PartProps) {
  const { read, isReading, readAgain } = useOwnerMonth({ userId, access, month });
  const page = partPage({ part, read, month, canOpen: access !== null });
  const { body } = page;
  return (
    <OwnPayPage
      title={page.title}
      subtitle={page.month}
      back={{ label: t("insights.title"), onPress: () => router.dismissTo("/insights") }}
    >
      {body.kind === "part" ? (
        <PartCard body={body} />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}

function PartCard({ body: { stale, topic, title, paid, rows, top, note } }: { body: PartBody }) {
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      <ChartCard topic={topic} title={title}>
        {paid ? <BarList rows={paid} top={paid[0]?.id ?? null} /> : null}
        {rows.length > 0 ? <BarList rows={rows} top={top} /> : null}
        {note ? <FormNote>{note}</FormNote> : null}
      </ChartCard>
    </>
  );
}
