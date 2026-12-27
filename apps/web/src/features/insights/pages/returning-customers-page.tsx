// `/insights/customers`: the customers who come back (B465, design v4 web-returning-customers). Read only.
import { Navigate } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { PageHeader } from "../../ui";
import { InsightStates } from "../components/InsightStates";
import { InsightsCrumb } from "../components/InsightsCrumb";
import { MonthPicker } from "../components/MonthPicker";
import { ReturningCards } from "../components/ReturningCards";
import { useReturningCustomers } from "../hooks/use-returning-customers";

export function ReturningCustomersPage() {
  const { businessId, state, returning, picked, callAgain, month, onRetry } =
    useReturningCustomers();
  // Too few jobs for charts: Insights shows the first ones. Replace, so Back does not return here.
  if (returning && !returning.hasCharts) {
    return <Navigate to="/insights" search={picked === null ? {} : { month: picked }} replace />;
  }
  return (
    <>
      <PageHeader
        eyebrow={<InsightsCrumb month={month.shown} here={t("insights.comeBack")} />}
        title={t("insights.comeBack")}
        subtitle={t("insights.comeBackSubtitle")}
        actions={state === "no_access" ? undefined : <MonthPicker month={month} />}
      />
      <InsightStates state={state} onRetry={onRetry}>
        {returning ? (
          // A new business starts with its short list.
          <ReturningCards key={businessId} returning={returning} callAgain={callAgain} />
        ) : null}
      </InsightStates>
    </>
  );
}
