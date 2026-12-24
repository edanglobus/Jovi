// `/insights`: the owner's month (B460, design v4 web-insights). Read only.
import { t } from "../../../i18n";
import { PageHeader, useOpenNewJob } from "../../ui";
import { compareHref } from "../compare";
import { ActOnCards } from "../components/ActOnCards";
import { BusinessCards } from "../components/BusinessCards";
import { ExportButton } from "../components/ExportButton";
import { FirstJobs } from "../components/FirstJobs";
import { MonthCards } from "../components/MonthCards";
import { MonthPicker } from "../components/MonthPicker";
import { OwnerStates } from "../components/OwnerStates";
import { PageLink } from "../components/PageLink";
import { useMoneyToActOn } from "../hooks/use-money-to-act-on";
import { type OwnerPage, useOwnerInsights } from "../hooks/use-owner-insights";
import { useComeBackCard } from "../hooks/use-returning-customers";
import { useTechPay } from "../hooks/use-tech-pay";
import { monthBefore, showsInMoney } from "../insights";
import { canSeeUnpaidJobs } from "../money-to-act-on";
import { daysLine } from "../owner";
import { TechPayCards } from "./insights-tech-pay";

function Header({ page }: { page: OwnerPage }) {
  const { insights, state, month } = page;
  return (
    <PageHeader
      title={t("insights.title")}
      // The first jobs are of all months, so no days.
      {...(insights && !insights.firstJobs && { subtitle: daysLine(insights) })}
      actions={
        state === "no_access" ? undefined : (
          <>
            <MonthPicker month={month} />
            {month.shown ? (
              <PageLink href={compareHref(month.shown, monthBefore(month.shown))}>
                {t("insights.compareMonths")}
              </PageLink>
            ) : null}
            {page.showExport ? (
              <ExportButton
                short
                on={page.canExport}
                exporting={page.exporting}
                building={page.building}
                onPress={page.onExport}
              />
            ) : null}
          </>
        )
      }
    />
  );
}

export function InsightsPage() {
  const page = useOwnerInsights(null);
  const { businesses, businessId, picked, state, online } = page;
  const pay = useTechPay(businessId, picked, state, online, businesses);
  const toActOn = useMoneyToActOn(page);
  const comeBack = useComeBackCard(page);
  const actOnCards = (
    <ActOnCards
      money={toActOn}
      comeBack={comeBack}
      canSeeJobs={businessId !== null && canSeeUnpaidJobs(businesses, businessId)}
    />
  );
  const openNewJob = useOpenNewJob();
  const canCreate = businessId !== null && businesses[businessId]?.includes("job.create");
  return (
    <OwnerStates page={page} header={<Header page={page} />} whenEmpty={() => actOnCards}>
      {(insights) => (
        <>
          {insights.firstJobs ? (
            <FirstJobs
              first={insights.firstJobs}
              timeZone={insights.timeZone}
              onNewJob={canCreate ? openNewJob : null}
            />
          ) : (
            <>
              <MonthCards insights={insights} />
              {actOnCards}
              <BusinessCards insights={insights} canSettle={showsInMoney(businesses, businessId)} />
            </>
          )}
          <TechPayCards month={insights.month} {...pay} />
        </>
      )}
    </OwnerStates>
  );
}
