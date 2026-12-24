// A tech's My month (B462, design/v4/insights/phone-my-month*.png): what they earned at one employer, or
// two and more compared. ../my-month.ts says what shows; this draws it.
import type { BusinessActions } from "@jovi/shared";
import { FilterChips } from "@jovi/ui";
import { router } from "expo-router";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { CompareCards } from "../components/CompareCards";
import { MonthCards } from "../components/MonthCards";
import { OwnPayPage, WaitingWords } from "../components/OwnPayPage";
import { useOwnMonth } from "../hooks/use-own-month";

export function MyMonthScreen() {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  // Another person starts with their own month and chip.
  return <MyMonth key={userId} userId={userId} businesses={businesses} />;
}

function MyMonth({ userId, businesses }: { userId: string; businesses: BusinessActions }) {
  const { page, pick, step, isReading, readAgain } = useOwnMonth(userId, businesses);
  const { chips, month, body } = page;
  return (
    <OwnPayPage
      title={t("myMonth.title")}
      back={{ label: t("tabs.money"), onPress: () => router.dismissTo("/money") }}
      stepper={{
        steps: month,
        words: { back: t("myMonth.back"), forward: t("myMonth.forward") },
        onStep: step,
      }}
      chips={
        chips.length > 0 ? (
          <FilterChips label={t("myMonth.employers")} chips={chips} onPress={pick} />
        ) : null
      }
    >
      {body.kind === "month" ? (
        <MonthCards body={body} />
      ) : body.kind === "compare" ? (
        <CompareCards body={body} />
      ) : (
        <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
      )}
    </OwnPayPage>
  );
}
