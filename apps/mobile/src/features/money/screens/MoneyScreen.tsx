// The Money tab (design v4 phone-money): who owes you and Settle up first, then Look back. A tech
// gets what they earned this week, their own balance, then Look back. The order comes from moneyParts.
import type { BusinessActions } from "@jovi/shared";
import { FormNote } from "@jovi/ui";
import { Fragment } from "react";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useSettleUpWeekday } from "../../business-settings";
import { EarnedThisWeek } from "../../insights";
import { TabScreen } from "../../shell";
import { BalanceCard } from "../components/BalanceCard";
import { LookBack } from "../components/LookBack";
import { OwnerBalances } from "../components/OwnerBalances";
import { moneyParts, settleDayBusiness, settleDayLine } from "../owner-balances";

const NO_BUSINESS: BusinessActions = {};

export function MoneyScreen() {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? NO_BUSINESS;
  const userId = signedIn?.userId ?? "";
  const weekday = useSettleUpWeekday(settleDayBusiness(businesses));
  const parts = signedIn ? moneyParts(businesses) : [];
  return (
    <TabScreen tab="money" scroll subtitle={settleDayLine(businesses, weekday) ?? undefined}>
      {parts.map((part) => {
        if (part.kind === "look_back") return <LookBack key="look_back" businesses={businesses} />;
        if (part.kind === "none") return <FormNote key="none">{t("money.none")}</FormNote>;
        const { businessId, number } = part;
        const actions = businesses[businessId] ?? [];
        return part.kind === "owner" ? (
          <OwnerBalances
            key={`${userId}/${businessId}`}
            userId={userId}
            businessId={businessId}
            actions={actions}
            number={number}
          />
        ) : (
          <Fragment key={`${userId}/${businessId}`}>
            <EarnedThisWeek
              userId={userId}
              businessId={businessId}
              business={number === null ? null : t("money.businessNumber", { number })}
            />
            <BalanceCard
              businessId={businessId}
              userId={userId}
              actions={actions}
              number={number}
            />
          </Fragment>
        );
      })}
    </TabScreen>
  );
}
