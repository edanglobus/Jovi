// The owner's Insights (B461, design/v4/insights/phone-insights*.png): what they kept this month and from
// what, or a new business's first jobs. ../insights.ts says what shows; this draws it.
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { newJobRoute } from "../../new-job";
import { usePageBack } from "../../shell";
import { FirstJobs } from "../components/FirstJobs";
import { OwnerCards } from "../components/OwnerCards";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import { useInsights } from "../hooks/use-owner-month";
import { type InsightsAccess, insightsAccess } from "../insights";

export function InsightsScreen() {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  const access = insightsAccess(businesses);
  // Another person or business starts with its own month.
  return <Insights key={`${userId}/${access?.businessId}`} userId={userId} access={access} />;
}

function Insights({ userId, access }: { userId: string; access: InsightsAccess | null }) {
  const { page, toActOn, step, isReading, readAgain } = useInsights({ userId, access });
  const { month, body } = page;
  return (
    <OwnPayPage
      title={t("insights.title")}
      back={usePageBack({ label: t("tabs.money"), href: "/money" })}
      stepper={
        month && {
          steps: month,
          words: { back: t("myMonth.back"), forward: t("myMonth.forward") },
          onStep: step,
        }
      }
    >
      {body.kind === "month" ? (
        <OwnerCards body={body} toActOn={toActOn} onReadAgain={readAgain} />
      ) : body.kind === "first" ? (
        <FirstJobs
          body={body}
          onNewJob={() => access && router.push(newJobRoute(access.businessId))}
        />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}
