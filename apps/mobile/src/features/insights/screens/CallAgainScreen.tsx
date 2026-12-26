// Every customer to call again (B465, design/v4/insights/phone-call-again.png), as of today. ../customers-back.ts
// says what shows; this draws it.
import { ChartCard, FormNote, GroupCard } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { CallRow } from "../components/CallRow";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import type { CallAgainBody } from "../customers-back";
import { useCallAgainPage } from "../hooks/use-customers-back";
import { type InsightsAccess, insightsAccess } from "../insights";

export function CallAgainScreen() {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  const access = insightsAccess(businesses);
  // Another person or business starts again.
  return <CallAgain key={`${userId}/${access?.businessId}`} userId={userId} access={access} />;
}

function CallAgain(props: { userId: string; access: InsightsAccess | null }) {
  const { page, isReading, readAgain } = useCallAgainPage(props);
  const { line, body } = page;
  return (
    <OwnPayPage
      title={t("insights.callAgain")}
      subtitle={line}
      back={{ label: t("insights.title"), onPress: () => router.dismissTo("/insights") }}
    >
      {body.kind === "list" ? (
        <Customers body={body} />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}

function Customers({ body: { stale, nobody, rows, limit } }: { body: CallAgainBody }) {
  return (
    <>
      {stale ? <FormNote announce>{stale}</FormNote> : null}
      {nobody ? (
        <ChartCard title={nobody} />
      ) : (
        <GroupCard>
          {rows.map((row) => (
            <CallRow key={row.id} customer={row} />
          ))}
        </GroupCard>
      )}
      {limit ? <FormNote>{limit}</FormNote> : null}
      {nobody ? null : <FormNote>{t("insights.leavesList")}</FormNote>}
    </>
  );
}
