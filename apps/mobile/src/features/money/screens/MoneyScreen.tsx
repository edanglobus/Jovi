// The Money tab (design v4 phone-money): who owes you and Settle up first, then Look back. A tech
// gets what they earned this week, their own balance, then Look back. The order comes from moneyParts.
import type { BusinessActions } from "@jovi/shared";
import { FormNote, NewGroups, Segmented } from "@jovi/ui";
import { Fragment, useState } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { useSettleUpWeekday } from "../../business-settings";
import { EarnedThisWeek, MyMonthTab } from "../../insights";
import { TabScreen, useBusinessNames } from "../../shell";
import { BalanceCard } from "../components/BalanceCard";
import { LookBack } from "../components/LookBack";
import { OwesGroups } from "../components/OwesGroups";
import { OwnBalance } from "../components/OwnBalance";
import { OwnerBalances } from "../components/OwnerBalances";
import { useNobodyToSettle } from "../hooks/use-money-alone";
import { lookBackRows } from "../look-back";
import {
  type MoneyPart,
  moneyParts,
  ownerBalanceBusinesses,
  settleDayBusiness,
  settleDayLine,
} from "../owner-balances";

const NO_BUSINESS: BusinessActions = {};

export function MoneyScreen() {
  const signedIn = useSignedIn();
  const isNewLook = useIsNewLook();
  if (isNewLook && signedIn) {
    // Another person starts on Settle up.
    const { userId, businesses } = signedIn;
    return <NewMoney key={userId} userId={userId} businesses={businesses} />;
  }
  return <OldMoney />;
}

type Person = { userId: string; businesses: BusinessActions };
type Tab = "settle" | "back";

/** The new look (B912, design/v4/servlex-look "Money"): what is open now, or the way to look back. */
function NewMoney({ userId, businesses }: Person) {
  const [tab, setTab] = useState<Tab>("settle");
  const owned = ownerBalanceBusinesses(businesses);
  const isTech = owned.length === 0;
  const isAlone = useNobodyToSettle(owned.length === 1 ? (owned[0] ?? null) : null);
  const hasMonth = isTech && moneyParts(businesses).some(({ kind }) => kind === "own");
  const hasBack = hasMonth || lookBackRows(businesses).length > 0;
  return (
    <NewGroups>
      <TabScreen tab="money">
        {hasBack ? (
          <Segmented<Tab>
            isRound
            label={t("money.view")}
            options={[
              {
                value: "settle",
                label: t(isAlone ? "moneyAlone.tab" : "money.owner.settleUp"),
              },
              { value: "back", label: t(hasMonth ? "myMonth.title" : "money.lookBack") },
            ]}
            value={tab}
            onValueChange={setTab}
          />
        ) : null}
        {tab === "settle" ? (
          <SettleTab userId={userId} businesses={businesses} hasMonth={hasMonth} />
        ) : (
          <>
            {hasMonth ? <MyMonthTab userId={userId} businesses={businesses} /> : null}
            <LookBack businesses={businesses} isTech={hasMonth} hasTitle={hasMonth} />
          </>
        )}
      </TabScreen>
    </NewGroups>
  );
}

/** `hasMonth`: this week stands in the My month tab. */
function SettleTab({ userId, businesses, hasMonth }: Person & { hasMonth: boolean }) {
  const names = useBusinessNames(userId);
  const weekday = useSettleUpWeekday(settleDayBusiness(businesses));
  const parts = moneyParts(businesses);
  return parts.map((part) => {
    if (part.kind === "look_back") return null;
    if (part.kind === "none") return <FormNote key="none">{t("money.none")}</FormNote>;
    const { businessId, number } = part;
    const place = { userId, businessId, actions: businesses[businessId] ?? [] };
    const name = nameOf(part, names);
    return part.kind === "owner" ? (
      <OwesGroups
        key={businessId}
        {...place}
        name={number === null ? null : name}
        settleDay={settleDayLine(businesses, weekday)}
      />
    ) : (
      <Fragment key={businessId}>
        {hasMonth ? null : (
          <EarnedThisWeek userId={userId} businessId={businessId} business={name} />
        )}
        <OwnBalance {...place} name={name} isOneOfMore={number !== null} />
      </Fragment>
    );
  });
}

/** Its name; "Business 2" of a person with more than one while it is not read. */
function nameOf(
  part: Extract<MoneyPart, { businessId: string }>,
  names: ReturnType<typeof useBusinessNames>,
): string | null {
  const name = names?.find(({ id }) => id === part.businessId)?.name;
  if (name) return name;
  return part.number === null ? null : t("money.businessNumber", { number: part.number });
}

function OldMoney() {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? NO_BUSINESS;
  const userId = signedIn?.userId ?? "";
  const weekday = useSettleUpWeekday(settleDayBusiness(businesses));
  const parts = signedIn ? moneyParts(businesses) : [];
  return (
    <TabScreen tab="money" subtitle={settleDayLine(businesses, weekday) ?? undefined}>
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
