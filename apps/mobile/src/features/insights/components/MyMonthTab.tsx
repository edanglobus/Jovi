// My month as a part of Money in the new look (B912, design/v4/servlex-look "Tech, my month"): the month
// between its arrows, then the same cards as the page of its own.
import type { BusinessActions } from "@jovi/shared";
import { FilterChips } from "@jovi/ui";
import { Fragment } from "react";
import { View } from "react-native";
import { t } from "../../../i18n";
import { useBusinessNames } from "../../shell";
import { useOwnMonth } from "../hooks/use-own-month";
import { employersOf } from "../my-month";
import { CompareCards } from "./CompareCards";
import { EarnedThisWeek } from "./EarnedThisWeek";
import { MonthCards } from "./MonthCards";
import { Stepper, WaitingWords } from "./OwnPayPage";

export function MyMonthTab({
  userId,
  businesses,
}: {
  userId: string;
  businesses: BusinessActions;
}) {
  const { page, pick, step, isReading, readAgain } = useOwnMonth(userId, businesses);
  const employers = employersOf(businesses, useBusinessNames(userId));
  const { chips, month, body } = page;
  const week = (
    <Fragment>
      {employers.map(({ id, name }) => (
        <EarnedThisWeek
          key={id}
          userId={userId}
          businessId={id}
          business={employers.length > 1 ? name : null}
        />
      ))}
    </Fragment>
  );
  return (
    <>
      <View style={{ alignItems: "flex-start" }}>
        <Stepper
          steps={month}
          words={{ back: t("myMonth.back"), forward: t("myMonth.forward") }}
          onStep={step}
        />
      </View>
      {chips.length > 0 ? (
        <FilterChips label={t("myMonth.employers")} chips={chips} onPress={pick} />
      ) : null}
      {body.kind === "month" ? (
        <MonthCards body={body} week={week} />
      ) : body.kind === "compare" ? (
        <>
          <CompareCards body={body} />
          {week}
        </>
      ) : (
        <>
          <WaitingWords body={body} isReading={isReading} onReadAgain={readAgain} />
          {week}
        </>
      )}
    </>
  );
}
