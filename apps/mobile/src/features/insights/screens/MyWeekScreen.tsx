// A tech's My week (B462, design/v4/insights/phone-my-week.png): each day's jobs and how their pay adds
// up. ../my-week.ts says what shows; this draws it.
import { seesOwnOnly } from "@jovi/shared";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import { WeekCards } from "../components/WeekCards";
import { useOwnWeek } from "../hooks/use-own-week";

interface MyWeekScreenProps {
  businessId: string;
  /** Any day of the week; null: this week. */
  day: string | null;
}

export function MyWeekScreen({ businessId, day }: MyWeekScreenProps) {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  const canOpen = seesOwnOnly(businesses[businessId] ?? []);
  // Another person, employer or day starts again.
  return (
    <MyWeek key={`${userId}/${businessId}/${day}`} {...{ userId, businessId, day, canOpen }} />
  );
}

function MyWeek(props: MyWeekScreenProps & { userId: string; canOpen: boolean }) {
  const { page, step, isReading, readAgain } = useOwnWeek(props);
  const { week, body } = page;
  return (
    <OwnPayPage
      title={t("myWeek.title")}
      back={{ label: t("myMonth.title"), onPress: () => router.dismissTo("/my-month") }}
      stepper={{
        steps: week,
        words: { back: t("myWeek.back"), forward: t("myWeek.forward") },
        onStep: step,
      }}
    >
      {body.kind === "week" ? (
        <WeekCards body={body} />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}
